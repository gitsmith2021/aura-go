/**
 * Aura Go UI primitives for the rider app (Figma 06 · Design System).
 * Same look as the customer app, with bigger touch targets (≥ 56 for primary actions, one-handed use).
 * Every colour, size, radius and font comes from @aurago/shared tokens — never hard-code them.
 */
import { Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { color, glass, layout, orderStatusColor, radius, spacing, typography } from '@aurago/shared';

export type IconName = ComponentProps<typeof Feather>['name'];
export const Icon = ({ name, size = layout.bottomNav.iconSize, tint = color.text.primary }: { name: IconName; size?: number; tint?: string }) =>
  <Feather name={name} size={size} color={tint} />;

export const tap = () => { void Haptics.selectionAsync().catch(() => undefined); };

// ---------------------------------------------------------------- Text
type Variant = keyof typeof typography;
export function Txt({ v = 'bodyLarge', c = color.text.primary, style, children, lines, upper, center }: {
  v?: Variant; c?: string; style?: StyleProp<TextStyle>; children: ReactNode; lines?: number; upper?: boolean; center?: boolean;
}) {
  return (
    <Text numberOfLines={lines} style={[typography[v], { color: c }, upper && { textTransform: 'uppercase' }, center && { textAlign: 'center' }, style]}>
      {children}
    </Text>
  );
}

// ---------------------------------------------------------------- Button
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'white' | 'onDark';
/** XL = rider primary action (56), L = 52, M = 44. */
type BtnSize = 'XL' | 'L' | 'M';
const btnHeight: Record<BtnSize, number> = { XL: layout.riderMinTouchTarget, L: 52, M: layout.minTouchTarget };
export function Button({ title, onPress, variant = 'primary', size = 'XL', height, disabled, loading, icon, style, accessibilityLabel }: {
  title: string; onPress?: () => void; variant?: BtnVariant; size?: BtnSize; height?: number; disabled?: boolean; loading?: boolean;
  icon?: IconName; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const off = disabled || loading;
  const bg = off && variant === 'primary' ? color.surface.disabled
    : { primary: color.brand.purple700, secondary: color.surface.white, ghost: 'transparent', white: color.surface.white, onDark: color.overlay.glassFill }[variant];
  const fg = off ? color.text.disabled : { primary: color.text.onBrand, secondary: color.text.brand, ghost: color.text.brand, white: color.text.brand, onDark: color.text.onBrand }[variant];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ disabled: !!off }}
      disabled={off} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [styles.btn, { height: height ?? btnHeight[size], backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: color.border.strong },
        variant === 'onDark' && { borderWidth: 1, borderColor: color.overlay.glassStroke }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon && <Icon name={icon} size={20} tint={fg} />}
        <Txt v="labelButton" c={fg}>{title}</Txt>
      </>}
    </Pressable>
  );
}

// ---------------------------------------------------------------- Surfaces
/** Light card: 1px border, no shadow (design rule 3). */
export const Card = ({ children, style, onPress }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: PressableProps['onPress'] }) =>
  onPress
    ? <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { backgroundColor: color.surface.canvas }, style]}>{children}</Pressable>
    : <View style={[styles.card, style]}>{children}</View>;

/** Frosted glass — ONLY on purple-900 areas (design rule 2). */
export function Glass({ children, style, intensity = 30 }: { children?: ReactNode; style?: StyleProp<ViewStyle>; intensity?: number }) {
  return (
    <View style={[styles.glassWrap, style]}>
      <BlurView intensity={intensity} tint="dark" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: glass.backgroundColor }]} />
      {children}
    </View>
  );
}

// ---------------------------------------------------------------- Small parts
export function StatusBadge({ status, label }: { status: keyof typeof orderStatusColor; label: string }) {
  const c = orderStatusColor[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {'dot' in c && <View style={[styles.badgeDot, { backgroundColor: c.dot }]} />}
      <Txt v="labelSmall" c={c.fg}>{label}</Txt>
    </View>
  );
}

export const Divider = () => <View style={{ height: 1, backgroundColor: color.border.default }} />;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) =>
  <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;

type Tone = 'info' | 'warning' | 'error' | 'success';
const toneBg: Record<Tone, string> = { info: color.status.infoBg, warning: color.status.warningBg, error: color.status.errorBg, success: color.status.successBg };
const toneFg: Record<Tone, string> = { info: color.status.infoFg, warning: color.status.warningFg, error: color.status.errorFg, success: color.status.successFg };
const toneIcon: Record<Tone, IconName> = { info: 'info', warning: 'alert-triangle', error: 'alert-circle', success: 'check-circle' };

/** Tinted message with an icon (riders read icons faster than text). */
export const Note = ({ children, tone = 'info', action }: { children: ReactNode; tone?: Tone; action?: ReactNode }) => (
  <View style={[styles.note, { backgroundColor: toneBg[tone] }]}>
    <Row style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
      <Icon name={toneIcon[tone]} size={20} tint={toneFg[tone]} />
      <Txt v="bodyStrong" c={toneFg[tone]} style={{ flex: 1 }}>{children}</Txt>
    </Row>
    {action}
  </View>
);

/** Round icon on a tinted disc, used at the start of rows. */
export const IconDisc = ({ name, tone = 'brand' }: { name: IconName; tone?: 'brand' | 'gold' }) => (
  <View style={[styles.disc, { backgroundColor: tone === 'gold' ? color.brand.gold100 : color.brand.purple100 }]}>
    <Icon name={name} size={20} tint={tone === 'gold' ? color.text.primary : color.text.brand} />
  </View>
);

export const Loading = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['2xl'] }}><ActivityIndicator color={color.brand.purple700} size="large" /></View>
);

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.lg, paddingHorizontal: spacing.lg },
  card: { backgroundColor: color.surface.white, borderColor: color.border.default, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
  glassWrap: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: glass.borderWidth, borderColor: glass.borderColor },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing['2xs'], alignSelf: 'flex-start', borderRadius: radius.full, paddingHorizontal: spacing.xs, paddingVertical: spacing['2xs'] },
  badgeDot: { width: spacing.xs, height: spacing.xs, borderRadius: radius.full },
  note: { borderRadius: radius.md, padding: spacing.sm, gap: spacing.sm },
  disc: { width: layout.minTouchTarget, height: layout.minTouchTarget, borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
});
