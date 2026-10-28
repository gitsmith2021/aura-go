'use client';
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Empty, ErrorNote, PageHeader } from '@/components/ui/Card';
import { Checkbox, Input, Select } from '@/components/ui/Field';
import { Modal } from '@/components/ui/Modal';
import { Loading } from '@/components/ui/Spinner';
import { Table } from '@/components/ui/Table';
import { useToast } from '@/components/ui/Toast';
import { IconPlus, IconUpload } from '@/components/ui/icons';
import { messageOf, must, rpc, useLoad } from '@/lib/api';
import { sb } from '@/lib/supabase';
import { dateTime } from '@/lib/format';
import { t } from '@/i18n/en';

type Banner = {
  id: string; title: string; subtitle: string | null; image_url: string | null; link_type: 'none' | 'outlet' | 'url';
  link_value: string | null; sort_order: number; is_active: boolean; starts_at: string | null; ends_at: string | null;
};
type OutletOpt = { id: string; name: string };
const MAX_BYTES = 3 * 1024 * 1024;

/** Promo banners on customer Home (admin-managed; no coupons in Phase 1). */
export default function BannersPage() {
  const [edit, setEdit] = useState<Banner | 'new' | null>(null);
  const data = useLoad(async () => ({
    banners: must(await sb().from('banners').select('*').order('sort_order').order('created_at')) as Banner[],
    outlets: (await rpc<OutletOpt[]>('admin_outlets')).map((o) => ({ id: o.id, name: o.name })),
  }), []);

  if (data.loading && !data.data) return <Loading label={t.common.loading} />;
  if (data.error || !data.data) return <ErrorNote>{data.error}</ErrorNote>;
  const outletName = (id: string | null) => data.data!.outlets.find((o) => o.id === id)?.name ?? '—';

  return (
    <div>
      <PageHeader title={t.admin.banners} action={<Button icon={<IconPlus />} onClick={() => setEdit('new')}>{t.admin.addBanner}</Button>} />
      <Table rows={data.data.banners} rowKey={(b) => b.id} onRow={(b) => setEdit(b)} empty={<Empty>{t.admin.addBanner}</Empty>} columns={[
        { key: 'img', label: '', render: (b) => b.image_url
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={b.image_url} alt="" className="h-10 w-20 rounded-sm object-cover" /> : <span className="block h-10 w-20 rounded-sm bg-brand-purple-100" /> },
        { key: 'title', label: t.admin.title, render: (b) => <span><span className="text-body-strong">{b.title}</span>{b.subtitle ? <span className="block text-caption text-text-secondary">{b.subtitle}</span> : null}</span> },
        { key: 'link', label: t.admin.link, render: (b) => b.link_type === 'outlet' ? outletName(b.link_value) : b.link_type === 'url' ? b.link_value : t.admin.linkNone },
        { key: 'when', label: `${t.admin.starts} – ${t.admin.ends}`, render: (b) => <span className="text-caption">{dateTime(b.starts_at)} – {dateTime(b.ends_at)}</span> },
        { key: 'sort', label: t.admin.sort, align: 'right', render: (b) => b.sort_order },
        { key: 'active', label: t.common.status, render: (b) => <Badge tone={b.is_active ? 'success' : 'neutral'}>{b.is_active ? t.common.active : t.common.inactive}</Badge> },
      ]} />
      {edit && <BannerModal banner={edit === 'new' ? null : edit} outlets={data.data.outlets}
        onClose={() => setEdit(null)} onSaved={() => { setEdit(null); data.reload(); }} />}
    </div>
  );
}

/** "2026-10-28T10:30" (IST, from <input type=datetime-local>) ↔ ISO */
const toIso = (local: string) => (local ? new Date(`${local}:00+05:30`).toISOString() : null);
const toLocal = (iso: string | null) => (iso
  ? new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16) : '');

function BannerModal({ banner, outlets, onClose, onSaved }: {
  banner: Banner | null; outlets: OutletOpt[]; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [f, setF] = useState({
    title: banner?.title ?? '', subtitle: banner?.subtitle ?? '', image_url: banner?.image_url ?? '',
    link_type: banner?.link_type ?? 'none', link_value: banner?.link_value ?? '', sort_order: String(banner?.sort_order ?? 0),
    is_active: banner?.is_active ?? true, starts: toLocal(banner?.starts_at ?? null), ends: toLocal(banner?.ends_at ?? null),
  });
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((s) => ({ ...s, [k]: e.target.value }));

  const upload = async (file: File) => {
    if (file.size > MAX_BYTES) return toast('Max 3 MB', 'error');
    setUploading(true);
    try {
      const ext = (file.name.split('.').pop() ?? 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `banners/${crypto.randomUUID()}.${ext}`;
      const { error } = await sb().storage.from('public-media').upload(path, file, { contentType: file.type });
      if (error) throw new Error(error.message);
      setF((s) => ({ ...s, image_url: sb().storage.from('public-media').getPublicUrl(path).data.publicUrl }));
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setUploading(false); }
  };

  const linkOk = f.link_type === 'none' || (f.link_type === 'outlet' && f.link_value) || (f.link_type === 'url' && /^https:\/\//.test(f.link_value));
  const valid = f.title.trim().length >= 2 && linkOk && (!f.starts || !f.ends || f.starts < f.ends);

  const save = async () => {
    setBusy(true);
    try {
      const row = {
        title: f.title.trim(), subtitle: f.subtitle.trim() || null, image_url: f.image_url || null, link_type: f.link_type,
        link_value: f.link_type === 'none' ? null : f.link_value, sort_order: Number(f.sort_order) || 0, is_active: f.is_active,
        starts_at: toIso(f.starts), ends_at: toIso(f.ends),
      };
      must(banner ? await sb().from('banners').update(row).eq('id', banner.id).select('id')
                  : await sb().from('banners').insert(row).select('id'));
      toast(t.toast.saved); onSaved();
    } catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!banner) return;
    setBusy(true);
    try { must(await sb().from('banners').delete().eq('id', banner.id).select('id')); toast(t.toast.done); onSaved(); }
    catch (e) { toast(messageOf(e), 'error'); }
    finally { setBusy(false); }
  };

  return (
    <Modal open wide onClose={onClose} title={banner ? banner.title : t.admin.addBanner}
      footer={<>
        {banner && <Button variant="danger" className="mr-auto" loading={busy} onClick={remove}>{t.common.remove}</Button>}
        <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        <Button loading={busy} disabled={!valid || uploading} onClick={save}>{t.common.save}</Button>
      </>}>
      <div className="grid grid-cols-1 gap-md md:grid-cols-2">
        <Input label={t.admin.title} value={f.title} maxLength={60} onChange={set('title')} />
        <Input label={t.admin.subtitle} value={f.subtitle} maxLength={120} onChange={set('subtitle')} />
        <div className="md:col-span-2 flex items-center gap-md">
          {f.image_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={f.image_url} alt="" className="h-20 w-40 rounded-md object-cover" />
            : <span className="block h-20 w-40 rounded-md bg-brand-purple-100" />}
          <label className="inline-flex h-9 cursor-pointer items-center gap-xs rounded-md border border-border-strong bg-surface-white px-sm text-label-sm text-text-brand hover:bg-brand-purple-100">
            <IconUpload width={16} height={16} /> {uploading ? t.common.loading : f.image_url ? t.riders.replace : t.riders.upload}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only"
              onChange={(e) => { const file = e.target.files?.[0]; if (file) void upload(file); e.target.value = ''; }} />
          </label>
        </div>
        <Select label={t.admin.link} value={f.link_type} onChange={(e) => setF((s) => ({ ...s, link_type: e.target.value as Banner['link_type'], link_value: '' }))}>
          <option value="none">{t.admin.linkNone}</option><option value="outlet">{t.admin.linkOutlet}</option><option value="url">{t.admin.linkUrl}</option>
        </Select>
        {f.link_type === 'outlet' && (
          <Select label={t.admin.linkOutlet} value={f.link_value} onChange={set('link_value')}>
            <option value="">—</option>{outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
        )}
        {f.link_type === 'url' && <Input label={t.admin.linkUrl} value={f.link_value} placeholder="https://" onChange={set('link_value')} />}
        {f.link_type === 'none' && <span />}
        <Input label={t.admin.starts} type="datetime-local" value={f.starts} onChange={set('starts')} />
        <Input label={t.admin.ends} type="datetime-local" value={f.ends} onChange={set('ends')} />
        <Input label={t.admin.sort} type="number" value={f.sort_order} onChange={set('sort_order')} />
        <div className="flex items-end"><Checkbox label={t.common.active} checked={f.is_active} onChange={(v) => setF((s) => ({ ...s, is_active: v }))} /></div>
      </div>
    </Modal>
  );
}
