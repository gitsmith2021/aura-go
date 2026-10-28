/**
 * Aura Go design tokens — exported from Figma "Food Delivery App Model"
 * (Stage 06 · Design System). Source of truth is the Figma variables:
 *   Aura Go · Primitives, Aura Go · Color, Aura Go · Spacing & Radius
 * Do not hard-code colours, sizes or radii in components — import from here.
 * If a value changes in Figma, update it here (and in tokens.css).
 */

/* ------------------------------------------------------------------ */
/* Primitives — raw brand values. Components should NOT use these     */
/* directly; use the semantic `color` map below.                      */
/* ------------------------------------------------------------------ */
export const primitives = {
  purple: { 50: '#F6F1FB', 100: '#EFE7F7', 200: '#DCCBEE', 300: '#BFA2DF', 400: '#9A6FCB', 500: '#6B2FA8', 600: '#5A2592', 700: '#4B1D7A', 800: '#3A1660', 900: '#2A0E45' },
  gold: { 100: '#F6EDCF', 300: '#E6CC7A', 500: '#C9A227', 700: '#8F7118' },
  silver: { 50: '#F7F6FA', 100: '#ECEDF1', 200: '#E2E2E8', 300: '#C7C9D1', 500: '#9A9AA5' },
  grey: { 500: '#6B6B73', 700: '#45454C', 900: '#2E2E33' },
  white: '#FFFFFF',
  green: { 100: '#E3F5EA', 600: '#1E7D46' },
  amber: { 100: '#FFF4D6', 600: '#9A6412' },
  red: { 100: '#FDE8E8', 600: '#B42318' },
  blue: { 100: '#E6F0FB', 600: '#1F5FA8' },
} as const;

const p = primitives;

/* ------------------------------------------------------------------ */
/* Semantic colours — what components use.                            */
/* ------------------------------------------------------------------ */
export const color = {
  brand: {
    purple900: p.purple[900], // dark hero bands, merchant sidebar
    purple700: p.purple[700], // primary buttons, active states
    purple500: p.purple[500], // focus, accents
    purple100: p.purple[100], // tinted backgrounds, selected chips
    gold500: p.gold[500],     // highlight accent (sparingly)
    gold100: p.gold[100],     // OTP card, soft highlight
    silver300: p.silver[300],
    silver100: p.silver[100],
  },
  text: {
    primary: p.grey[900],
    secondary: p.grey[500],
    onBrand: p.white,
    brand: p.purple[700],
    disabled: p.silver[500],
  },
  surface: {
    white: p.white,
    canvas: p.silver[50],
    disabled: p.silver[100],
  },
  border: {
    default: p.silver[200], // subtle 1px border on light cards
    strong: p.silver[300],  // inputs, unselected controls
    focus: p.purple[500],
  },
  status: {
    successBg: p.green[100], successFg: p.green[600],
    warningBg: p.amber[100], warningFg: p.amber[600],
    errorBg: p.red[100], errorFg: p.red[600],
    infoBg: p.blue[100], infoFg: p.blue[600],
  },
  /** Frosted glass — ONLY on dark (purple-900) areas. */
  overlay: {
    glassFill: 'rgba(255,255,255,0.10)',
    glassStroke: 'rgba(255,255,255,0.22)',
    /** Behind dialogs, sheets and drawers. */
    scrim: 'rgba(42,14,69,0.45)',
    /** Band behind text on photos (purple-900 at 70%). */
    photo: 'rgba(42,14,69,0.70)',
  },
} as const;

/** Order status → badge colours (Status badge component). */
export const orderStatusColor = {
  placed: { bg: color.status.infoBg, fg: color.status.infoFg },
  accepted: { bg: color.brand.purple100, fg: color.text.brand },
  preparing: { bg: color.status.warningBg, fg: color.status.warningFg },
  ready: { bg: color.brand.gold100, fg: color.text.primary, dot: color.brand.gold500 },
  picked_up: { bg: color.status.infoBg, fg: color.status.infoFg },
  delivered: { bg: color.status.successBg, fg: color.status.successFg },
  rejected: { bg: color.status.errorBg, fg: color.status.errorFg },
  cancelled: { bg: color.status.errorBg, fg: color.status.errorFg },
} as const;

/* ------------------------------------------------------------------ */
/* Spacing & radius                                                    */
/* ------------------------------------------------------------------ */
export const spacing = { '2xs': 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, '2xl': 32, '3xl': 48 } as const;

/** Kept deliberately tight. Pills/circles use `full`. */
export const radius = { sm: 6, md: 8, lg: 12, xl: 16, full: 999 } as const;

/* ------------------------------------------------------------------ */
/* Typography — Plus Jakarta Sans                                      */
/* Mobile: @expo-google-fonts/plus-jakarta-sans                        */
/* Web: Google Fonts "Plus Jakarta Sans" 400/500/600/700/800           */
/* letterSpacing is in px (Figma % × fontSize / 100).                  */
/* ------------------------------------------------------------------ */
export const fontFamily = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
} as const;

type TextStyle = { fontFamily: string; fontWeight: '400' | '500' | '600' | '700' | '800'; fontSize: number; lineHeight: number; letterSpacing: number };
const ts = (family: keyof typeof fontFamily, weight: TextStyle['fontWeight'], size: number, lhPct: number, lsPct: number): TextStyle => ({
  fontFamily: fontFamily[family], fontWeight: weight, fontSize: size, lineHeight: Math.round((size * lhPct) / 100), letterSpacing: +((size * lsPct) / 100).toFixed(2),
});

export const typography = {
  display: ts('extrabold', '800', 40, 120, -2),
  h1: ts('bold', '700', 28, 125, -1),
  h2: ts('bold', '700', 22, 130, -0.5),
  h3: ts('bold', '700', 18, 135, 0),
  bodyLarge: ts('regular', '400', 16, 150, 0),
  bodyMedium: ts('regular', '400', 14, 150, 0),
  bodyStrong: ts('semibold', '600', 14, 145, 0),
  labelButton: ts('semibold', '600', 16, 120, 0),
  labelSmall: ts('semibold', '600', 12, 130, 0),
  caption: ts('regular', '400', 12, 140, 0),
  overline: ts('bold', '700', 11, 130, 10), // use with textTransform: 'uppercase'
  numericOtp: ts('extrabold', '800', 28, 120, 8),
  numericPrice: ts('bold', '700', 16, 130, 0),
} as const;

/* ------------------------------------------------------------------ */
/* Elevation — shadows tinted with brand purple-900 (#2A0E45).        */
/* Light cards use a 1px border instead of a shadow.                   */
/* ------------------------------------------------------------------ */
const shadowColor = p.purple[900];
export const elevation = {
  /** Small controls on images (icon buttons on banners). */
  card: { shadowColor, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 1 },
  /** Floating: bottom nav pill, cart bar, footer CTAs, search pill. */
  raised: { shadowColor, shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.10, shadowRadius: 12, elevation: 4 },
  /** Bottom sheets and tracking sheet. */
  sheet: { shadowColor, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.18, shadowRadius: 32, elevation: 12 },
} as const;

/** Frosted glass for dark areas. On native use expo-blur <BlurView intensity={30} tint="dark" />. */
export const glass = {
  backgroundColor: color.overlay.glassFill,
  borderColor: color.overlay.glassStroke,
  borderWidth: 1,
  blurRadius: 20,
} as const;

/* ------------------------------------------------------------------ */
/* Layout constants                                                    */
/* ------------------------------------------------------------------ */
export const layout = {
  screenPaddingX: spacing.lg,         // 20
  bottomNav: { height: 60, inset: 16, iconSize: 24 }, // floating pill, 16px from sides & bottom
  bottomNavClearance: 96,             // padding-bottom for scroll content under the nav
  minTouchTarget: 44,
  riderMinTouchTarget: 56,            // rider app: bigger targets, one-handed use
} as const;

export const theme = { primitives, color, orderStatusColor, spacing, radius, fontFamily, typography, elevation, glass, layout } as const;
export type Theme = typeof theme;
export default theme;
