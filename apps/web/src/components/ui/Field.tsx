import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

const control =
  'w-full rounded-md border border-border-strong bg-surface-white px-sm text-body-md text-text-primary placeholder:text-text-disabled ' +
  'focus:border-border-focus focus:outline-none focus:ring-2 focus:ring-brand-purple-100 disabled:bg-surface-disabled';

type Wrap = { label?: string; help?: string; error?: string; children: ReactNode; htmlFor?: string };

export function FieldWrap({ label, help, error, children, htmlFor }: Wrap) {
  return (
    <div className="flex flex-col gap-2xs">
      {label && <label htmlFor={htmlFor} className="text-label-sm text-text-primary">{label}</label>}
      {children}
      {error ? <p className="text-caption text-status-error-fg">{error}</p> : help ? <p className="text-caption text-text-secondary">{help}</p> : null}
    </div>
  );
}

type Common = { label?: string; help?: string; error?: string };

export function Input({ label, help, error, id, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & Common) {
  const fid = id ?? rest.name;
  return (
    <FieldWrap label={label} help={help} error={error} htmlFor={fid}>
      <input id={fid} {...rest} className={`${control} h-11 ${error ? 'border-status-error-fg' : ''} ${className}`} />
    </FieldWrap>
  );
}

export function Select({ label, help, error, id, className = '', children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & Common) {
  const fid = id ?? rest.name;
  return (
    <FieldWrap label={label} help={help} error={error} htmlFor={fid}>
      <select id={fid} {...rest} className={`${control} h-11 ${className}`}>{children}</select>
    </FieldWrap>
  );
}

export function Textarea({ label, help, error, id, className = '', ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement> & Common) {
  const fid = id ?? rest.name;
  return (
    <FieldWrap label={label} help={help} error={error} htmlFor={fid}>
      <textarea id={fid} rows={3} {...rest} className={`${control} py-xs ${className}`} />
    </FieldWrap>
  );
}

export function Checkbox({ label, checked, onChange, disabled }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <label className="flex cursor-pointer items-start gap-xs text-body-md text-text-primary">
      <input type="checkbox" className="mt-[3px] h-4 w-4 accent-[var(--color-brand-purple-700)]" checked={checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)} />
      <span>{label}</span>
    </label>
  );
}
