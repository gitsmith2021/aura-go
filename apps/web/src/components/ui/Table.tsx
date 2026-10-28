import type { ReactNode } from 'react';

export type Column<T> = { key: string; label: string; render: (row: T) => ReactNode; align?: 'right' };

/** Simple bordered table. Rows are clickable when `onRow` is given. */
export function Table<T>({ rows, columns, rowKey, onRow, empty }: {
  rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; onRow?: (row: T) => void; empty?: ReactNode;
}) {
  if (!rows.length && empty) return <>{empty}</>;
  return (
    <div className="overflow-x-auto rounded-lg border border-border-default bg-surface-white">
      <table className="w-full border-collapse text-left text-body-md">
        <thead className="bg-surface-canvas">
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`whitespace-nowrap px-md py-sm text-overline uppercase text-text-secondary ${c.align === 'right' ? 'text-right' : ''}`}>{c.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRow ? () => onRow(r) : undefined}
              className={`border-t border-border-default ${onRow ? 'cursor-pointer hover:bg-brand-purple-100' : ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`px-md py-sm align-middle text-text-primary ${c.align === 'right' ? 'text-right tabular-nums' : ''}`}>{c.render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
