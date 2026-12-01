import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, glass, layout, radius, spacing, strings, typography } from '@aurago/shared';

const t = strings();
const tiles = [t.home.tileMostOrdered, t.home.tileUnder15, t.home.tileChaats];

/** Stage 0 placeholder: proves the app boots, loads Plus Jakarta Sans and reads shared tokens. Real Home (C03) comes in Stage 4. */
export default function Index() {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: layout.bottomNavClearance }}>
      <View style={styles.band}>
        <SafeAreaView edges={['top']}>
          <Text style={styles.brand}>{t.common.appName}</Text>
          <View style={styles.tiles}>
            {tiles.map((label) => (
              <View key={label} style={styles.tile}>
                <Text style={styles.tileText}>{label}</Text>
              </View>
            ))}
          </View>
        </SafeAreaView>
      </View>
      <View style={styles.card}>
        <Text style={styles.body}>{t.dev.setupOk}</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  band: { backgroundColor: color.brand.purple900, paddingHorizontal: layout.screenPaddingX, paddingBottom: spacing.xl },
  brand: { ...typography.h2, color: color.text.onBrand, marginTop: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  tile: { flex: 1, ...glass, borderRadius: radius.lg, padding: spacing.sm },
  tileText: { ...typography.labelSmall, color: color.text.onBrand },
  card: {
    margin: layout.screenPaddingX,
    padding: spacing.lg,
    backgroundColor: color.surface.white,
    borderColor: color.border.default,
    borderWidth: 1,
    borderRadius: radius.lg,
  },
  body: { ...typography.bodyMedium, color: color.text.secondary },
});
