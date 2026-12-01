import { StyleSheet, View } from 'react-native';
import { color, radius, spacing } from '@aurago/shared';
import { Txt } from '@/components/ui';
import { t } from '@/i18n/en';

/** Pickup · Drop · OTP — three bars; done and current steps are filled. */
export function StepProgress({ current }: { current: 0 | 1 | 2 }) {
  const steps = t.delivery.steps;
  return (
    <View accessible accessibilityLabel={`${t.delivery.stepOf(current + 1, steps.length)}: ${steps[current]}`} style={styles.row}>
      {steps.map((label, i) => (
        <View key={label} style={styles.step}>
          <View style={[styles.bar, i <= current && styles.barOn]} />
          <Txt v="labelSmall" c={i === current ? color.text.brand : i < current ? color.text.primary : color.text.secondary}>{label}</Txt>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.xs },
  step: { flex: 1, gap: spacing['2xs'] },
  bar: { height: spacing['2xs'], borderRadius: radius.full, backgroundColor: color.border.default },
  barOn: { backgroundColor: color.brand.purple700 },
});
