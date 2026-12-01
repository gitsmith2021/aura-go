'use client';
import { useState } from 'react';
import { callFn, must, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { date, dateTime, phone } from '@/lib/format';
import { OPTIONAL_DOCS, REQUIRED_DOCS, type DocType, type Rider, type RiderDoc } from '@/lib/types';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Textarea } from '@/components/ui/Field';
import { Badge, RiderStatusBadge } from '@/components/ui/Badge';
import { Card, ErrorNote } from '@/components/ui/Card';
import { Loading } from '@/components/ui/Spinner';
import { IconUpload } from '@/components/ui/icons';
import { useToast } from '@/components/ui/Toast';
import { t } from '@/i18n/en';

const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = 'image/jpeg,image/png,image/webp,application/pdf';

type Props = { riderId: string; canEdit: boolean; isAdmin?: boolean; onChanged?: () => void };

/** Rider detail: details, branch mapping, documents, background verification, status actions. */
export function RiderPanel({ riderId, canEdit, isAdmin, onChanged }: Props) {
  const toast = useToast();
  const rider = useLoad(async () => must(await sb().from('riders')
    .select('id, brand_id, full_name, phone, vehicle_number, status, bg_verified_at, bg_notes, is_online, last_seen_at, created_at, rider_outlets(outlet_id)')
    .eq('id', riderId).single()) as Rider, [riderId]);
  const docs = useLoad(async () => must(await sb().from('rider_documents')
    .select('id, rider_id, doc_type, file_path, uploaded_at').eq('rider_id', riderId).order('uploaded_at', { ascending: false })) as RiderDoc[], [riderId]);
  const outlets = useLoad(async () => {
    if (!rider.data) return [] as { id: string; name: string }[];
    return must(await sb().from('outlets').select('id, name').eq('brand_id', rider.data.brand_id).order('name')) as { id: string; name: string }[];
  }, [rider.data?.brand_id]);

  if (rider.loading && !rider.data) return <Loading label={t.common.loading} />;
  if (rider.error || !rider.data) return <ErrorNote>{rider.error}</ErrorNote>;
  const r = rider.data;

  const refresh = () => { rider.reload(); docs.reload(); onChanged?.(); };
  const action = async (body: Record<string, unknown>, okText?: string) => {
    try {
      const res = await callFn<{ smsSent?: boolean }>('rider-admin', { riderId, ...body });
      toast(okText ?? (body.action === 'activate' ? t.riders.activated(!!res.smsSent) : t.toast.saved));
      refresh();
      return true;
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); return false; }
  };

  return (
    <div className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-center gap-sm">
        <RiderStatusBadge status={r.status} />
        {r.status === 'active' && <Badge tone={r.is_online ? 'success' : 'neutral'}>{r.is_online ? t.board.online : t.board.offline}</Badge>}
        <span className="text-caption text-text-secondary">{t.riders.lastSeen}: {dateTime(r.last_seen_at)}</span>
      </div>
      {!canEdit && <p className="text-caption text-text-secondary">{t.riders.ownerOnly}</p>}

      <DetailsCard rider={r} canEdit={canEdit} outlets={outlets.data ?? []} onSave={(patch) => action({ action: 'update', ...patch })} />
      <DocumentsCard rider={r} docs={docs.data ?? []} canEdit={canEdit} onUploaded={refresh} />
      <VerificationCard rider={r} docs={docs.data ?? []} canEdit={canEdit || !!isAdmin} action={action} />
    </div>
  );
}

function DetailsCard({ rider, canEdit, outlets, onSave }: {
  rider: Rider; canEdit: boolean; outlets: { id: string; name: string }[];
  onSave: (patch: { fullName?: string; vehicleNumber?: string | null; outletIds?: string[] }) => Promise<boolean>;
}) {
  const [name, setName] = useState(rider.full_name);
  const [vehicle, setVehicle] = useState(rider.vehicle_number ?? '');
  const [mapped, setMapped] = useState<string[]>((rider.rider_outlets ?? []).map((o) => o.outlet_id));
  const [saving, setSaving] = useState(false);
  const dirty = name !== rider.full_name || vehicle !== (rider.vehicle_number ?? '') ||
    mapped.slice().sort().join() !== (rider.rider_outlets ?? []).map((o) => o.outlet_id).sort().join();

  return (
    <Card title={t.riders.details}>
      <div className="grid grid-cols-1 gap-md md:grid-cols-2">
        <Input label={t.common.name} name="name" value={name} disabled={!canEdit} onChange={(e) => setName(e.target.value)} />
        <Input label={t.riders.loginPhone} name="phone" value={phone(rider.phone)} disabled />
        <Input label={t.riders.vehicle} name="vehicle" value={vehicle} disabled={!canEdit} maxLength={20}
          onChange={(e) => setVehicle(e.target.value.toUpperCase())} />
      </div>
      <fieldset className="mt-md">
        <legend className="text-label-sm text-text-primary">{t.riders.branches}</legend>
        <p className="mb-xs text-caption text-text-secondary">{t.riders.branchesHelp}</p>
        <div className="flex flex-wrap gap-md">
          {outlets.map((o) => (
            <Checkbox key={o.id} label={o.name} checked={mapped.includes(o.id)} disabled={!canEdit}
              onChange={(v) => setMapped((m) => (v ? [...m, o.id] : m.filter((x) => x !== o.id)))} />
          ))}
        </div>
      </fieldset>
      {canEdit && (
        <div className="mt-md flex justify-end">
          <Button disabled={!dirty || !mapped.length || name.trim().length < 2} loading={saving}
            onClick={async () => { setSaving(true); await onSave({ fullName: name.trim(), vehicleNumber: vehicle.trim() || null, outletIds: mapped }); setSaving(false); }}>
            {t.common.save}
          </Button>
        </div>
      )}
    </Card>
  );
}

/** Storage path {brand}/{rider}/{type}-{timestamp}.{ext} — required by the rider-docs bucket policies. */
function docPath(rider: Rider, type: DocType, fileName: string): string {
  const ext = (fileName.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  return `${rider.brand_id}/${rider.id}/${type}-${Date.now()}.${ext}`;
}

function DocumentsCard({ rider, docs, canEdit, onUploaded }: { rider: Rider; docs: RiderDoc[]; canEdit: boolean; onUploaded: () => void }) {
  const toast = useToast();
  const [uploading, setUploading] = useState<DocType | null>(null);

  const latest = (type: DocType) => docs.find((d) => d.doc_type === type);

  const upload = async (type: DocType, file: File) => {
    if (file.size > MAX_BYTES) return toast(t.riders.docsHelp, 'error');
    setUploading(type);
    try {
      const path = docPath(rider, type, file.name);
      const up = await sb().storage.from('rider-docs').upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw new Error(up.error.message);
      const { data: { session } } = await sb().auth.getSession();
      must(await sb().from('rider_documents').insert({ rider_id: rider.id, doc_type: type, file_path: path, uploaded_by: session?.user.id }).select('id'));
      toast(t.toast.saved);
      onUploaded();
    } catch (e) { toast(e instanceof Error ? e.message : String(e), 'error'); }
    finally { setUploading(null); }
  };

  const view = async (doc: RiderDoc) => {
    const { data, error } = await sb().storage.from('rider-docs').createSignedUrl(doc.file_path, 60);
    if (error || !data) return toast(error?.message ?? t.toast.failed, 'error');
    window.open(data.signedUrl, '_blank', 'noopener');
  };

  const row = (type: DocType, required: boolean) => {
    const doc = latest(type);
    return (
      <li key={type} className="flex items-center justify-between gap-sm py-sm">
        <div>
          <p className="text-body-strong text-text-primary">{t.riders.docTypes[type]}</p>
          <p className="text-caption text-text-secondary">
            {required ? t.riders.required : t.riders.optional}{doc ? ` · ${date(doc.uploaded_at)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-xs">
          {doc ? <Badge tone="success">✓</Badge> : required ? <Badge tone="warning">!</Badge> : null}
          {doc && <Button size="sm" variant="ghost" onClick={() => void view(doc)}>{t.common.view}</Button>}
          {canEdit && (
            <label className={`inline-flex h-9 cursor-pointer items-center gap-2xs rounded-md border border-border-strong px-sm text-label-sm text-text-brand hover:bg-brand-purple-100 ${uploading ? 'pointer-events-none opacity-50' : ''}`}>
              <IconUpload width={16} height={16} /> {uploading === type ? t.common.saving : doc ? t.riders.replace : t.riders.upload}
              <input type="file" accept={ACCEPT} className="sr-only"
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(type, f); }} />
            </label>
          )}
        </div>
      </li>
    );
  };

  return (
    <Card title={t.riders.documents}>
      <p className="mb-xs text-caption text-text-secondary">{t.riders.docsHelp}</p>
      <ul className="divide-y divide-border-default">
        {REQUIRED_DOCS.map((d) => row(d, true))}
        {OPTIONAL_DOCS.map((d) => row(d, false))}
      </ul>
    </Card>
  );
}

function VerificationCard({ rider, docs, canEdit, action }: {
  rider: Rider; docs: RiderDoc[]; canEdit: boolean;
  action: (body: Record<string, unknown>, okText?: string) => Promise<boolean>;
}) {
  const [notes, setNotes] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDeactivate, setConfirmDeactivate] = useState(false);
  const docsComplete = REQUIRED_DOCS.every((d) => docs.some((x) => x.doc_type === d));

  const run = async (name: string, body: Record<string, unknown>) => {
    setBusy(name); await action(body); setBusy(null);
  };

  return (
    <Card title={t.riders.verification}>
      {rider.bg_verified_at ? (
        <div className="mb-md rounded-md bg-status-success-bg px-sm py-xs text-body-md text-status-success-fg">
          {t.riders.verifiedBy(date(rider.bg_verified_at))}{rider.bg_notes ? ` — ${rider.bg_notes}` : ''}
        </div>
      ) : canEdit && rider.status === 'draft' ? (
        <div className="mb-md flex flex-col gap-sm">
          <Textarea label={t.riders.verifyNotes} name="notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
          <Checkbox label={t.riders.verifyConfirm} checked={confirmed} onChange={setConfirmed} />
          {!docsComplete && <p className="text-caption text-status-warning-fg">{t.riders.docsHelp}</p>}
          <div>
            <Button variant="secondary" loading={busy === 'verify'} disabled={!docsComplete || !confirmed || notes.trim().length < 3}
              onClick={() => void run('verify', { action: 'verify', notes: notes.trim() })}>{t.riders.recordVerification}</Button>
          </div>
        </div>
      ) : null}

      {canEdit && (
        <div className="flex flex-wrap gap-sm">
          {(rider.status === 'verified' || rider.status === 'suspended') && (
            <Button loading={busy === 'activate'} onClick={() => void run('activate', { action: 'activate' })}>
              {rider.status === 'verified' ? t.riders.activate : t.riders.reactivate}
            </Button>
          )}
          {rider.status === 'draft' && <Button disabled>{t.riders.activate}</Button>}
          {rider.status === 'active' && (
            <Button variant="secondary" loading={busy === 'suspend'} onClick={() => void run('suspend', { action: 'suspend' })}>{t.riders.suspend}</Button>
          )}
          {!confirmDeactivate ? (
            <Button variant="danger" onClick={() => setConfirmDeactivate(true)}>{t.riders.deactivate}</Button>
          ) : (
            <div className="flex w-full flex-col gap-xs rounded-md bg-status-error-bg p-sm">
              <p className="text-body-md text-status-error-fg">{t.riders.deactivateConfirm}</p>
              <div className="flex gap-xs">
                <Button variant="danger" loading={busy === 'deactivate'} onClick={() => void run('deactivate', { action: 'deactivate' })}>{t.common.confirm}</Button>
                <Button variant="ghost" onClick={() => setConfirmDeactivate(false)}>{t.common.cancel}</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
