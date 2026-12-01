import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { color, radius, spacing } from '@aurago/shared';
import { JobGone } from '@/components/StateScreens';
import { StepProgress } from '@/components/StepProgress';
import { Button, Card, IconDisc, Loading, Row, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { callPhone, goHome, navigateTo } from '@/lib/actions';
import { addressLine, km } from '@/lib/format';
import { useRider } from '@/lib/rider';
import { useDeliveryJob } from '@/lib/useDeliveryJob';
import { t } from '@/i18n/en';

/** R04 — Drop: customer (only while assigned), Navigate, Call, prepaid chip, "Arrived — enter OTP". */
export default function DropScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { job, gone } = useDeliveryJob(id, 'drop');
  const { refresh } = useRider();

  if (!job) return gone ? <JobGone title={t.delivery.dropTitle} /> : <Loading />;
  const c = job.customer;

  return (
    <Screen title={`${t.delivery.dropTitle} · ${t.alert.order(job.order.orderNo)}`} onBack={goHome} onRefresh={() => void refresh()}
      footer={<Button title={t.delivery.arrived} icon="key" onPress={() => router.push(`/delivery/${job.order.id}/otp`)} />}>
      <StatusBar style="dark" />
      <StepProgress current={1} />

      {/* Map preview needs the Ola Maps key; until then Navigate opens Google Maps. */}
      <Card style={styles.map}>
        <IconDisc name="map" />
        <Txt v="bodyMedium" c={color.text.secondary} style={{ flex: 1 }}>{t.delivery.mapSoon}</Txt>
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <Row style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
          <IconDisc name="map-pin" />
          <View style={{ flex: 1, gap: spacing['2xs'] }}>
            <Txt v="overline" c={color.text.secondary} upper>{t.delivery.customer}</Txt>
            <Txt v="h3">{c?.name ?? job.drop.area}</Txt>
            {c && <Txt v="bodyLarge">{addressLine([c.line1, c.line2, c.city, c.pincode])}</Txt>}
            {c?.landmark && <Txt v="bodyMedium" c={color.text.secondary}>{t.delivery.landmark}: {c.landmark}</Txt>}
            <Txt v="bodyMedium" c={color.text.secondary}>{job.drop.area} · {km(job.drop.distanceM)}</Txt>
          </View>
        </Row>
        <Row style={{ gap: spacing.sm }}>
          <Button title={t.common.navigate} icon="navigation" variant="secondary" size="L" style={{ flex: 1 }}
            disabled={!c} onPress={() => c && void navigateTo(c)} />
          <Button title={t.common.call} icon="phone" variant="secondary" size="L" style={{ flex: 1 }}
            disabled={!c} onPress={() => void callPhone(c?.phone)} />
        </Row>
      </Card>

      <View style={styles.prepaid}>
        <Txt v="labelSmall" c={color.status.successFg}>{t.delivery.prepaid}</Txt>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  map: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: color.brand.purple100, borderColor: color.brand.purple100 },
  prepaid: { alignSelf: 'flex-start', backgroundColor: color.status.successBg, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: spacing['2xs'] },
});
