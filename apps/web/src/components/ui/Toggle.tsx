'use client';

export function Toggle({ checked, onChange, label, disabled, onDark }: {
  checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; onDark?: boolean;
}) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-xs text-body-strong ${onDark ? 'text-text-on-brand' : 'text-text-primary'} ${disabled ? 'opacity-50' : ''}`}>
      <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
        className={`relative h-6 w-11 rounded-full transition-colors ${checked ? 'bg-status-success-fg' : 'bg-border-strong'}`}>
        <span className={`absolute top-[2px] h-5 w-5 rounded-full bg-surface-white transition-all ${checked ? 'left-[22px]' : 'left-[2px]'}`} />
      </button>
      {label}
    </label>
  );
}
