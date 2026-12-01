import { StyleSheet, View } from 'react-native';
import { color, radius, spacing } from '@aurago/shared';
import { Glass, Txt } from '@/components/ui';
import { t } from '@/i18n/en';

const SIZE = 168;
const TICKS = 60;
const TICK_W = spacing['2xs'];
const TICK_H = spacing.sm;

/**
 * Glass countdown ring for the assignment alert: 60 tick marks, gold while time is left (one per second
 * of a 60 s window). Built from plain views — no SVG library needed.
 */
export function CountdownRing({ seconds, fraction }: { seconds: number; fraction: number }) {
  const lit = Math.round(fraction * TICKS);
  const reach = SIZE / 2 - TICK_H / 2 - spacing.xs;
  return (
    <View accessible accessibilityRole="timer" accessibilityLabel={`${seconds} ${t.alert.seconds}`} style={styles.wrap}>
      <Glass style={styles.disc} />
      {Array.from({ length: TICKS }, (_, i) => (
        <View key={i} style={[styles.tick, { backgroundColor: i < lit ? color.brand.gold500 : color.overlay.glassStroke,
          transform: [{ rotate: `${(i * 360) / TICKS}deg` }, { translateY: -reach }] }]} />
      ))}
      <View style={styles.center} pointerEvents="none">
        <Txt v="display" c={color.text.onBrand}>{seconds}</Txt>
        <Txt v="labelSmall" c={color.brand.silver300} upper>{t.alert.seconds}</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: SIZE, height: SIZE, alignSelf: 'center' },
  disc: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.full },
  tick: { position: 'absolute', left: SIZE / 2 - TICK_W / 2, top: SIZE / 2 - TICK_H / 2, width: TICK_W, height: TICK_H, borderRadius: radius.full },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
});
