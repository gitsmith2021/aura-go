/**
 * Aura Go Tailwind preset — maps Tailwind utilities to the design-token CSS variables
 * in packages/shared/src/theme/tokens.css. Use in tailwind.config.ts: `presets: [auraPreset]`.
 * Examples: bg-brand-purple-900, text-text-secondary, border-border-default, rounded-lg, p-md, shadow-raised.
 */
import type { Config } from 'tailwindcss';

const v = (name: string) => `var(--${name})`;

// NOTE: spacing keys (xs, md, 2xl…) also feed max-w-* in Tailwind v4 — use arbitrary widths (max-w-[28rem]) for containers.
const auraPreset: Partial<Config> = {
  theme: {
    extend: {
      colors: {
        brand: {
          'purple-900': v('color-brand-purple-900'), 'purple-700': v('color-brand-purple-700'),
          'purple-500': v('color-brand-purple-500'), 'purple-100': v('color-brand-purple-100'),
          'gold-500': v('color-brand-gold-500'), 'gold-100': v('color-brand-gold-100'),
          'silver-300': v('color-brand-silver-300'), 'silver-100': v('color-brand-silver-100'),
        },
        text: {
          primary: v('color-text-primary'), secondary: v('color-text-secondary'),
          'on-brand': v('color-text-on-brand'), brand: v('color-text-brand'), disabled: v('color-text-disabled'),
        },
        surface: { white: v('color-surface-white'), canvas: v('color-surface-canvas'), disabled: v('color-surface-disabled') },
        border: { default: v('color-border-default'), strong: v('color-border-strong'), focus: v('color-border-focus') },
        status: {
          'success-bg': v('color-status-success-bg'), 'success-fg': v('color-status-success-fg'),
          'warning-bg': v('color-status-warning-bg'), 'warning-fg': v('color-status-warning-fg'),
          'error-bg': v('color-status-error-bg'), 'error-fg': v('color-status-error-fg'),
          'info-bg': v('color-status-info-bg'), 'info-fg': v('color-status-info-fg'),
        },
        glass: { fill: v('color-overlay-glass-fill'), stroke: v('color-overlay-glass-stroke') },
        scrim: v('color-overlay-scrim'),
      },
      spacing: {
        '2xs': v('spacing-2xs'), xs: v('spacing-xs'), sm: v('spacing-sm'), md: v('spacing-md'),
        lg: v('spacing-lg'), xl: v('spacing-xl'), '2xl': v('spacing-2xl'), '3xl': v('spacing-3xl'),
      },
      borderRadius: { sm: v('radius-sm'), md: v('radius-md'), lg: v('radius-lg'), xl: v('radius-xl'), full: v('radius-full') },
      boxShadow: { card: v('shadow-card'), raised: v('shadow-raised'), sheet: v('shadow-sheet') },
      fontFamily: { sans: ['var(--font-sans)'] },
      fontSize: {
        display: ['40px', { lineHeight: '48px', letterSpacing: '-0.8px', fontWeight: '800' }],
        h1: ['28px', { lineHeight: '35px', letterSpacing: '-0.28px', fontWeight: '700' }],
        h2: ['22px', { lineHeight: '29px', letterSpacing: '-0.11px', fontWeight: '700' }],
        h3: ['18px', { lineHeight: '24px', fontWeight: '700' }],
        'body-lg': ['16px', { lineHeight: '24px' }],
        'body-md': ['14px', { lineHeight: '21px' }],
        'body-strong': ['14px', { lineHeight: '20px', fontWeight: '600' }],
        'label-btn': ['16px', { lineHeight: '19px', fontWeight: '600' }],
        'label-sm': ['12px', { lineHeight: '16px', fontWeight: '600' }],
        caption: ['12px', { lineHeight: '17px' }],
        overline: ['11px', { lineHeight: '14px', letterSpacing: '1.1px', fontWeight: '700' }],
      },
    },
  },
};

export default auraPreset;
