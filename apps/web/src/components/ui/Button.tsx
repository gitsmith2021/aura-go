import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Spinner } from './Spinner';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'onDark';
type Size = 'md' | 'sm';

const variants: Record<Variant, string> = {
  primary: 'bg-brand-purple-700 text-text-on-brand hover:bg-brand-purple-900 disabled:bg-surface-disabled disabled:text-text-disabled',
  secondary: 'bg-surface-white text-text-brand border border-border-strong hover:bg-brand-purple-100 disabled:text-text-disabled',
  ghost: 'bg-transparent text-text-brand hover:bg-brand-purple-100 disabled:text-text-disabled',
  danger: 'bg-surface-white text-status-error-fg border border-status-error-fg hover:bg-status-error-bg disabled:opacity-50',
  onDark: 'glass text-text-on-brand hover:bg-glass-stroke',
};
const sizes: Record<Size, string> = {
  md: 'h-11 px-md text-label-btn rounded-md',
  sm: 'h-9 px-sm text-label-sm rounded-md',
};

export function Button({
  variant = 'primary', size = 'md', loading, icon, children, className = '', disabled, ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: Size; loading?: boolean; icon?: ReactNode }) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-xs font-sans transition-colors disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading ? <Spinner small /> : icon}
      {children}
    </button>
  );
}
