import { router } from 'expo-router';
import { View } from 'react-native';
import { color, spacing } from '@aurago/shared';
import { Button, Card, Icon, Row, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { useAddress } from '@/lib/address';
import { t } from '@/i18n/en';

/** Saved addresses — tap one to deliver there. */
export default function Addresses() {
  const { addresses, current, select } = useAddress();
  return (
    <Screen title={t.address.title} footer={<Button title={t.address.add} icon="plus" onPress={() => router.push('/addresses/new')} />}>
      {addresses.map((a) => {
        const on = current?.id === a.id;
        return (
          <Card key={a.id} onPress={() => { select(a.id); router.back(); }}
            style={on ? { borderColor: color.brand.purple500, backgroundColor: color.brand.purple100 } : undefined}>
            <Row style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
              <Icon name={a.label === 'Work' ? 'briefcase' : a.label === 'Home' ? 'home' : 'map-pin'} size={20} tint={color.text.brand} />
              <View style={{ flex: 1, gap: 2 }}>
                <Row style={{ gap: spacing.xs }}>
                  <Txt v="bodyStrong">{a.label}</Txt>
                  {a.is_default && <Txt v="caption" c={color.text.secondary}>· {t.address.default}</Txt>}
                </Row>
                <Txt v="caption" c={color.text.secondary}>
                  {[a.line1, a.line2, a.landmark, a.city, a.pincode].filter(Boolean).join(', ')}
                </Txt>
              </View>
              {on && <Icon name="check" size={20} tint={color.text.brand} />}
            </Row>
          </Card>
        );
      })}
      {!addresses.length && <Txt v="bodyMedium" c={color.text.secondary} center>{t.home.needAddress}</Txt>}
    </Screen>
  );
}
