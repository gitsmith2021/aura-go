import { Pressable, StyleSheet, View } from 'react-native';
import { color, layout, radius, spacing } from '@aurago/shared';
import { Icon, Txt, tap } from '@/components/ui';
import { t } from '@/i18n/en';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'back'] as const;

/** Large numeric keypad for one-handed OTP entry (R05). */
export function Keypad({ onKey, disabled }: { onKey: (key: string) => void; disabled?: boolean }) {
  return (
    <View style={styles.grid}>
      {KEYS.map((k, i) => k === ''
        ? <View key={i} style={styles.key} />
        : (
          <Pressable key={i} disabled={disabled} accessibilityRole="button"
            accessibilityLabel={k === 'back' ? t.delivery.backspace : t.delivery.digit(k)}
            onPress={() => { tap(); onKey(k); }}
            style={({ pressed }) => [styles.key, styles.keyOn, pressed && { backgroundColor: color.brand.purple100 }, disabled && { opacity: 0.5 }]}>
            {k === 'back' ? <Icon name="delete" size={28} /> : <Txt v="h1">{k}</Txt>}
          </Pressable>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, justifyContent: 'space-between' },
  key: { width: '31%', height: layout.riderMinTouchTarget + spacing.xs, borderRadius: radius.lg, alignItems: 'center', justifyContent: 'center' },
  keyOn: { backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.border.default },
});
