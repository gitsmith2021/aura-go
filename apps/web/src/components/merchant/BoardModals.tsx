'use client';
import { useState } from 'react';
import type { BoardOrder, Rider } from '@/lib/types';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Textarea } from '@/components/ui/Field';
import { Badge, RiderStatusBadge } from '@/components/ui/Badge';
import { ErrorNote } from '@/components/ui/Card';
import { t } from '@/i18n/en';

export function RejectModal({ order, onClose, onConfirm }: {
  order: BoardOrder | null; onClose: () => void; onConfirm: (orderId: string, reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState(t.board.rejectReasons[0]!);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const OTHER = t.board.rejectReasons[t.board.rejectReasons.length - 1];
  const finalReason = reason === OTHER ? other.trim() : reason;
  return (
    <Modal open={!!order} onClose={onClose} title={`${t.board.rejectTitle} #${order?.order_no ?? ''}`}
      footer={<>
        <Button variant="ghost" onClick={onClose}>{t.common.cancel}</Button>
        <Button variant="danger" loading={busy} disabled={!finalReason}
          onClick={async () => { if (!order) return; setBusy(true); try { await onConfirm(order.id, finalReason); onClose(); } finally { setBusy(false); } }}>
          {t.board.reject}
        </Button>
      </>}>
      <p className="mb-md text-body-md text-text-secondary">{t.board.rejectHelp}</p>
      <div className="flex flex-col gap-xs">
        {t.board.rejectReasons.map((r) => (
          <label key={r} className="flex items-center gap-xs text-body-md text-text-primary">
            <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--color-brand-purple-700)]" /> {r}
          </label>
        ))}
        {reason === OTHER && <Textarea name="other" value={other} maxLength={200} onChange={(e) => setOther(e.target.value)} />}
      </div>
    </Modal>
  );
}

export function AssignRiderModal({ order, riders, busyRiderIds, onClose, onAssign }: {
  order: BoardOrder | null; riders: Rider[]; busyRiderIds: Set<string>;
  onClose: () => void; onAssign: (orderId: string, riderId: string) => Promise<void>;
}) {
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const usable = riders.filter((r) => r.status === 'active');
  return (
    <Modal open={!!order} onClose={onClose} title={`${t.board.assignTitle} · #${order?.order_no ?? ''}`}>
      {error && <div className="mb-sm"><ErrorNote>{error}</ErrorNote></div>}
      {!usable.length ? <p className="text-body-md text-text-secondary">{t.board.noRidersMapped}</p> : (
        <ul className="divide-y divide-border-default">
          {usable.map((r) => {
            const busy = busyRiderIds.has(r.id) && r.id !== order?.rider_id;
            return (
              <li key={r.id} className="flex items-center justify-between gap-sm py-sm">
                <div>
                  <p className="text-body-strong text-text-primary">{r.full_name}</p>
                  <div className="mt-2xs flex gap-2xs">
                    <Badge tone={r.is_online ? 'success' : 'neutral'}>{r.is_online ? t.board.online : t.board.offline}</Badge>
                    {busy && <Badge tone="warning">{t.board.busy}</Badge>}
                    {r.status !== 'active' && <RiderStatusBadge status={r.status} />}
                  </div>
                </div>
                <Button size="sm" variant={r.id === order?.rider_id ? 'secondary' : 'primary'} loading={saving === r.id}
                  disabled={r.id === order?.rider_id || busy}
                  onClick={async () => {
                    if (!order) return;
                    setSaving(r.id); setError(null);
                    try { await onAssign(order.id, r.id); onClose(); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setSaving(null); }
                  }}>
                  {t.board.assign}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Modal>
  );
}
