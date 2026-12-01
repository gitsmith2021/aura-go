'use client';
import { useEffect, type ReactNode } from 'react';
import { t } from '@/i18n/en';

/** Centered dialog (floating → uses the `sheet` shadow). Closes on Escape and backdrop click. */
export function Modal({ open, onClose, title, children, footer, wide }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim p-md" onMouseDown={onClose}>
      <div role="dialog" aria-modal aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className={`flex max-h-[90vh] w-full flex-col rounded-xl bg-surface-white shadow-sheet ${wide ? 'max-w-[48rem]' : 'max-w-[32rem]'}`}>
        <header className="flex items-center justify-between border-b border-border-default px-lg py-md">
          <h2 className="text-h3 text-text-primary">{title}</h2>
          <button onClick={onClose} aria-label={t.common.close} className="rounded-md p-2xs text-text-secondary hover:bg-brand-silver-100">✕</button>
        </header>
        <div className="overflow-y-auto px-lg py-md">{children}</div>
        {footer && <footer className="flex justify-end gap-sm border-t border-border-default px-lg py-md">{footer}</footer>}
      </div>
    </div>
  );
}

/** Right-side panel for details (rider, order). */
export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-scrim" onMouseDown={onClose}>
      <aside role="dialog" aria-label={title} onMouseDown={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-[42rem] flex-col bg-surface-canvas shadow-sheet">
        <header className="flex items-center justify-between border-b border-border-default bg-surface-white px-lg py-md">
          <h2 className="text-h2 text-text-primary">{title}</h2>
          <button onClick={onClose} aria-label={t.common.close} className="rounded-md p-2xs text-text-secondary hover:bg-brand-silver-100">✕</button>
        </header>
        <div className="flex-1 overflow-y-auto p-lg">{children}</div>
      </aside>
    </div>
  );
}
