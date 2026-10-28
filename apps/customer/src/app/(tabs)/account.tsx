import Constants from 'expo-constants';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, radius, spacing } from '@aurago/shared';
import { Button, Card, Divider, Icon, Row, Txt, type IconName } from '@/components/ui';
import { phone } from '@/lib/format';
import { useAddress } from '@/lib/address';
import { useSession } from '@/lib/session';
import { t } from '@/i18n/en';

function Item({ icon, label, detail, onPress }: { icon: IconName; label: string; detail?: string; onPress: () => void }) {
  return (
    <Card onPress={onPress} style={{ borderWidth: 0, borderRadius: 0, paddingHorizontal: 0 }}>
      <Row style={{ gap: spacing.sm }}>
        <Icon name={icon} size={20} tint={color.text.brand} />
        <View style={{ flex: 1 }}>
          <Txt v="bodyStrong">{label}</Txt>
          {detail && <Txt v="caption" c={color.text.secondary} lines={1}>{detail}</Txt>}
        </View>
        <Icon name="chevron-right" size={18} tint={color.text.secondary} />
      </Row>
    </Card>
  );
}

export default function Account() {
  const { profile, signOut } = useSession();
  const { addresses } = useAddress();
  return (
    <SafeAreaView edges={['top']} style={{ flex: 1, backgroundColor: color.surface.canvas }}>
      <ScrollView contentContainerStyle={{ padding: layout.screenPaddingX, gap: spacing.md, paddingBottom: layout.bottomNavClearance }}>
        <Txt v="h2">{t.account.title}</Txt>
        <Card>
          <Row style={{ gap: spacing.md }}>
            <View style={styles.avatar}><Txt v="h2" c={color.text.brand}>{(profile?.full_name ?? '?').slice(0, 1).toUpperCase()}</Txt></View>
            <View style={{ flex: 1 }}>
              <Txt v="h3" lines={1}>{profile?.full_name}</Txt>
              <Txt v="bodyMedium" c={color.text.secondary}>{phone(profile?.phone)}</Txt>
            </View>
          </Row>
        </Card>
        <Card style={{ paddingVertical: 0 }}>
          <Item icon="map-pin" label={t.account.addresses} detail={addresses.map((a) => a.label).join(' · ') || undefined}
            onPress={() => router.push('/addresses')} />
          <Divider />
          <Item icon="shopping-bag" label={t.orders.title} onPress={() => router.navigate('/orders')} />
        </Card>
        <Button title={t.account.signOut} variant="secondary" icon="log-out" onPress={() => void signOut()} />
        <Txt v="caption" c={color.text.secondary} center>{t.account.version} {Constants.expoConfig?.version ?? ''}</Txt>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 56, height: 56, borderRadius: radius.full, backgroundColor: color.brand.purple100, alignItems: 'center', justifyContent: 'center' },
});
