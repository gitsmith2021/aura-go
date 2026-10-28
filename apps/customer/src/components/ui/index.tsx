/**
 * Aura Go UI primitives for the customer app (Figma 06 · Design System).
 * Every colour, size, radius and font comes from @aurago/shared tokens — never hard-code them.
 */
import { Feather } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextInput, View,
  type PressableProps, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { color, glass, layout, orderStatusColor, radius, spacing, typography } from '@aurago/shared';

export type IconName = ComponentProps<typeof Feather>['name'];
export const Icon = ({ name, size = layout.bottomNav.iconSize, tint = color.text.primary }: { name: IconName; size?: number; tint?: string }) =>
  <Feather name={name} size={size} color={tint} />;

export const tap = () => { if (Platform.OS !== 'web') void Haptics.selectionAsync().catch(() => undefined); };

// ---------------------------------------------------------------- Text
type Variant = keyof typeof typography;
export function Txt({ v = 'bodyMedium', c = color.text.primary, style, children, lines, upper, center }: {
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
type BtnSize = 'L' | 'M' | 'S';
const btnHeight: Record<BtnSize, number> = { L: 52, M: layout.minTouchTarget, S: 36 };
export function Button({ title, onPress, variant = 'primary', size = 'L', disabled, loading, icon, style, accessibilityLabel }: {
  title: string; onPress?: () => void; variant?: BtnVariant; size?: BtnSize; disabled?: boolean; loading?: boolean;
  icon?: IconName; style?: StyleProp<ViewStyle>; accessibilityLabel?: string;
}) {
  const off = disabled || loading;
  const bg = off && variant === 'primary' ? color.surface.disabled
    : { primary: color.brand.purple700, secondary: color.surface.white, ghost: 'transparent', white: color.surface.white, onDark: color.overlay.glassFill }[variant];
  const fg = off ? color.text.disabled : { primary: color.text.onBrand, secondary: color.text.brand, ghost: color.text.brand, white: color.text.brand, onDark: color.text.onBrand }[variant];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? title} accessibilityState={{ disabled: !!off }}
      disabled={off} onPress={() => { tap(); onPress?.(); }}
      style={({ pressed }) => [styles.btn, { height: btnHeight[size], backgroundColor: bg, opacity: pressed ? 0.85 : 1 },
        variant === 'secondary' && { borderWidth: 1, borderColor: color.border.strong },
        variant === 'onDark' && { borderWidth: 1, borderColor: color.overlay.glassStroke }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>
        {icon && <Icon name={icon} size={18} tint={fg} />}
        <Txt v={size === 'S' ? 'labelSmall' : 'labelButton'} c={fg}>{title}</Txt>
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
export const VegMark = ({ veg }: { veg: boolean }) => (
  <View accessibilityLabel={veg ? 'Vegetarian' : 'Non-vegetarian'}
    style={[styles.veg, { borderColor: veg ? color.status.successFg : color.status.errorFg }]}>
    <View style={[styles.vegDot, { backgroundColor: veg ? color.status.successFg : color.status.errorFg }]} />
  </View>
);

export function StatusBadge({ status, label }: { status: keyof typeof orderStatusColor; label: string }) {
  const c = orderStatusColor[status];
  return (
    <View style={[styles.badge, { backgroundColor: c.bg }]}>
      {'dot' in c && <View style={[styles.badgeDot, { backgroundColor: c.dot }]} />}
      <Txt v="labelSmall" c={c.fg}>{label}</Txt>
    </View>
  );
}

export function Chip({ label, selected, onPress, onDark }: { label: string; selected?: boolean; onPress?: () => void; onDark?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: !!selected }} onPress={() => { tap(); onPress?.(); }}
      style={[styles.chip, selected
        ? { backgroundColor: color.brand.purple100, borderColor: color.brand.purple500 }
        : { backgroundColor: onDark ? color.overlay.glassFill : color.surface.white, borderColor: onDark ? color.overlay.glassStroke : color.border.default }]}>
      <Txt v="labelSmall" c={selected ? color.text.brand : onDark ? color.text.onBrand : color.text.primary}>{label}</Txt>
    </Pressable>
  );
}

/** ADD → − n + (Figma: Quantity stepper). */
export function QtyStepper({ qty, onAdd, onRemove, disabled, addLabel = 'ADD' }: {
  qty: number; onAdd: () => void; onRemove: () => void; disabled?: boolean; addLabel?: string;
}) {
  if (qty <= 0) {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={addLabel} disabled={disabled}
        onPress={() => { tap(); onAdd(); }} style={[styles.stepper, styles.stepperAdd, disabled && { opacity: 0.5 }]}>
        <Txt v="labelButton" c={color.text.brand}>{addLabel}</Txt>
      </Pressable>
    );
  }
  return (
    <View style={[styles.stepper, { backgroundColor: color.brand.purple700 }]}>
      <Pressable accessibilityLabel="Remove one" hitSlop={8} onPress={() => { tap(); onRemove(); }} style={styles.stepBtn}><Icon name="minus" size={16} tint={color.text.onBrand} /></Pressable>
      <Txt v="labelButton" c={color.text.onBrand}>{qty}</Txt>
      <Pressable accessibilityLabel="Add one" hitSlop={8} disabled={disabled || qty >= 20} onPress={() => { tap(); onAdd(); }} style={styles.stepBtn}><Icon name="plus" size={16} tint={color.text.onBrand} /></Pressable>
    </View>
  );
}

export function Field({ label, help, error, style, ...rest }: TextInputProps & { label: string; help?: string; error?: string | null }) {
  return (
    <View style={{ gap: spacing['2xs'] }}>
      <Txt v="labelSmall" c={color.text.secondary}>{label}</Txt>
      <TextInput placeholderTextColor={color.text.disabled}
        style={[styles.input, typography.bodyLarge, { color: color.text.primary }, !!error && { borderColor: color.status.errorFg }, style]} {...rest} />
      {error ? <Txt v="caption" c={color.status.errorFg}>{error}</Txt> : help ? <Txt v="caption" c={color.text.secondary}>{help}</Txt> : null}
    </View>
  );
}

export const Divider = () => <View style={{ height: 1, backgroundColor: color.border.default }} />;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) =>
  <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>;

export const Note = ({ children, tone = 'info' }: { children: ReactNode; tone?: 'info' | 'warning' | 'error' | 'success' }) => {
  const bg = { info: color.status.infoBg, warning: color.status.warningBg, error: color.status.errorBg, success: color.status.successBg }[tone];
  const fg = { info: color.status.infoFg, warning: color.status.warningFg, error: color.status.errorFg, success: color.status.successFg }[tone];
  return <View style={{ backgroundColor: bg, borderRadius: radius.md, padding: spacing.sm }}><Txt v="caption" c={fg}>{children}</Txt></View>;
};

export const Loading = () => (
  <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing['2xl'] }}><ActivityIndicator color={color.brand.purple700} /></View>
);

const styles = StyleSheet.create({
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.md, paddingHorizontal: spacing.lg },
  card: { backgroundColor: color.surface.white, borderColor: color.border.default, borderWidth: 1, borderRadius: radius.lg, padding: spacing.md },
  glassWrap: { overflow: 'hidden', borderRadius: radius.lg, borderWidth: glass.borderWidth, borderColor: glass.borderColor },
  veg: { width: 16, height: 16, borderWidth: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  vegDot: { width: 7, height: 7, borderRadius: radius.full },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing['2xs'], alignSelf: 'flex-start', borderRadius: radius.full, paddingHorizontal: spacing.xs, paddingVertical: 3 },
  badgeDot: { width: 6, height: 6, borderRadius: radius.full },
  chip: { height: 32, paddingHorizontal: spacing.sm, borderRadius: radius.full, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  stepper: { width: 92, height: 36, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepperAdd: { justifyContent: 'center', backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.brand.purple500 },
  stepBtn: { width: 30, height: 36, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 48, borderWidth: 1, borderColor: color.border.strong, borderRadius: radius.md, paddingHorizontal: spacing.md, backgroundColor: color.surface.white },
});
