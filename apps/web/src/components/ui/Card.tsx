import type { ReactNode } from 'react';

/** Light card: 1px border, no shadow (design rule). */
export function Card({ children, className = '', title, action }: { children: ReactNode; className?: string; title?: string; action?: ReactNode }) {
  return (
    <section className={`rounded-lg border border-border-default bg-surface-white ${className}`}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-sm border-b border-border-default px-lg py-sm">
          {title && <h2 className="text-h3 text-text-primary">{title}</h2>}
          {action}
        </header>
      )}
      <div className="p-lg">{children}</div>
    </section>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-lg flex flex-wrap items-end justify-between gap-md">
      <div>
        <h1 className="text-h1 text-text-primary">{title}</h1>
        {subtitle && <p className="mt-2xs text-body-md text-text-secondary">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-lg border border-dashed border-border-strong p-xl text-center text-body-md text-text-secondary">{children}</p>;
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <p role="alert" className="rounded-md bg-status-error-bg px-sm py-xs text-body-md text-status-error-fg">{children}</p>;
}

export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'warn' | 'error' }) {
  const color = tone === 'error' ? 'text-status-error-fg' : tone === 'warn' ? 'text-status-warning-fg' : 'text-text-primary';
  return (
    <div className="rounded-lg border border-border-default bg-surface-white p-lg">
      <p className="text-label-sm uppercase text-text-secondary">{label}</p>
      <p className={`mt-xs text-h1 ${color}`}>{value}</p>
    </div>
  );
}
