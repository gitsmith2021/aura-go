import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, glass, layout, radius, spacing, strings, typography } from '@aurago/shared';

const t = strings();

/** Stage 0 placeholder: proves the app boots and reads shared tokens. Real rider Home (R01) comes in Stage 5. */
export default function Index() {
  return (
    <View style={styles.screen}>
      <View style={styles.band}>
        <SafeAreaView edges={['top']}>
          <Text style={styles.brand}>{t.common.appName}</Text>
          <View style={styles.switch}>
            <Text style={styles.switchText}>{t.rider.offline}</Text>
          </View>
        </SafeAreaView>
      </View>
      <View style={styles.card}>
        <Text style={styles.body}>{t.dev.setupOk}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.surface.canvas },
  band: { backgroundColor: color.brand.purple900, paddingHorizontal: layout.screenPaddingX, paddingBottom: spacing.xl },
  brand: { ...typography.h2, color: color.text.onBrand, marginTop: spacing.md },
  switch: {
    ...glass,
    alignSelf: 'flex-start',
    marginTop: spacing.lg,
    minHeight: layout.riderMinTouchTarget,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    borderRadius: radius.full,
  },
  switchText: { ...typography.labelButton, color: color.text.onBrand },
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
