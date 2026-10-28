import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';
import { color, radius, spacing } from '@aurago/shared';
import { Icon, Txt, tap } from '@/components/ui';
import { inr, km } from '@/lib/format';
import type { HomeOutlet } from '@/lib/types';
import { t } from '@/i18n/en';

/** Photo or the brand placeholder (purple-100 + store icon). */
export function Photo({ uri, height, iconSize = 28 }: { uri: string | null | undefined; height: number; iconSize?: number }) {
  return (
    <View style={[styles.photo, { height }]}>
      <Icon name="shopping-bag" size={iconSize} tint={color.brand.purple500} />
      {uri ? <Image source={{ uri }} contentFit="cover" transition={150} style={StyleSheet.absoluteFill} accessibilityIgnoresInvertColors /> : null}
    </View>
  );
}

/** Restaurant card (2-column feed). Closed / paused outlets are dimmed. */
export function RestaurantCard({ outlet, onPress }: { outlet: HomeOutlet; onPress: () => void }) {
  const down = !outlet.is_open || outlet.is_paused;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${outlet.brand_name}, ${outlet.outlet_name}`}
      onPress={() => { tap(); onPress(); }} style={({ pressed }) => [styles.card, pressed && { opacity: 0.9 }]}>
      <View style={down && { opacity: 0.55 }}>
        <Photo uri={outlet.cover_url} height={112} />
        <View style={styles.eta}>
          <Icon name="clock" size={12} tint={color.text.onBrand} />
          <Txt v="labelSmall" c={color.text.onBrand}>
            {down ? (outlet.is_paused ? t.home.paused : t.home.closed) : t.home.mins(outlet.eta_min)}
          </Txt>
        </View>
      </View>
      <View style={styles.body}>
        <Txt v="bodyStrong" lines={1}>{outlet.brand_name}</Txt>
        <Txt v="caption" c={color.text.secondary} lines={1}>{outlet.cuisines || outlet.categories.join(', ')}</Txt>
        <Txt v="caption" c={color.text.secondary} lines={1}>
          {outlet.outlet_name} · {km(outlet.distance_m)} · {inr(outlet.delivery_fee)}
        </Txt>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flex: 1, backgroundColor: color.surface.white, borderWidth: 1, borderColor: color.border.default, borderRadius: radius.lg, overflow: 'hidden' },
  photo: { backgroundColor: color.brand.purple100, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  eta: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: spacing['2xs'], paddingHorizontal: spacing.xs, paddingVertical: spacing['2xs'], backgroundColor: color.overlay.photo },
  body: { padding: spacing.sm, gap: 2 },
});
