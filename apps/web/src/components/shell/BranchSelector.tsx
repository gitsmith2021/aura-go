'use client';
import { useOutlet } from './OutletContext';
import { t } from '@/i18n/en';

/** Glass branch selector on the dark sidebar. */
export function BranchSelector() {
  const { outlets, current, select } = useOutlet();
  if (!outlets.length) return null;
  return (
    <label className="glass block rounded-md px-sm py-xs">
      <span className="text-overline uppercase text-brand-silver-300">{t.board.branch}</span>
      <select value={current?.outlet_id ?? ''} onChange={(e) => select(e.target.value)} aria-label={t.board.branch}
        className="mt-2xs w-full bg-transparent text-body-strong text-text-on-brand focus:outline-none [&>option]:text-text-primary">
        {outlets.map((o) => (
          <option key={o.outlet_id} value={o.outlet_id}>{o.outlet_name}</option>
        ))}
      </select>
    </label>
  );
}
