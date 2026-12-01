import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { color, layout, radius, spacing } from '@aurago/shared';
import { CountdownRing } from '@/components/CountdownRing';
import { Button, Card, Divider, IconDisc, Row, Txt } from '@/components/ui';
import { callPhone } from '@/lib/actions';
import { messageOf } from '@/lib/api';
import { startAlert, stopAlert } from '@/lib/alertSound';
import { fractionLeft, secondsLeft, windowSeconds } from '@/lib/countdown';
import { km } from '@/lib/format';
import { itemCount } from '@/lib/job';
import { useRider, type Job } from '@/lib/rider';
import { t } from '@/i18n/en';

/**
 * R02 — full-screen assignment alert, on top of every screen while an assignment waits for acknowledgement.
 * Rings and vibrates until the rider acknowledges or time runs out. There is no decline: on timeout the
 * server gives the order to the next rider and sets this rider offline.
 */
export function AssignmentAlert() {
  const { job } = useRider();
  if (job?.assignmentStatus !== 'pending_ack') return null;
  return <AlertView key={job.assignmentId} job={job} />;
}

function AlertView({ job }: { job: Job }) {
  const { acknowledge, refresh } = useRider();
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const left = secondsLeft(job, now);
  const live = left > 0;

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 250);
    const back = BackHandler.addEventListener('hardwareBackPress', () => true);   // cannot be dismissed
    return () => { clearInterval(id); back.remove(); stopAlert(); };
  }, []);

  // Ring while time is left; once it is over, ask the server what happened (it reassigns).
  useEffect(() => {
    if (live) { void startAlert(); return; }
    stopAlert();
    const id = setTimeout(() => { void refresh(); }, 2_000);
    return () => clearTimeout(id);
  }, [live, refresh]);

  async function onAcknowledge() {
    setBusy(true); setError(null);
    stopAlert();
    try {
      const orderId = await acknowledge();
      router.push(`/delivery/${orderId}/pickup`);
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
      void refresh();
    }
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />
      <SafeAreaView edges={['top', 'bottom']} style={styles.safe}>
        <Txt v="overline" c={color.brand.gold500} upper center>{t.alert.overline}</Txt>
        <CountdownRing seconds={left} fraction={fractionLeft(left, windowSeconds(job.assignedAt, job.ackDeadline))} />

        <Card style={styles.card}>
          <Row style={styles.line}>
            <IconDisc name="shopping-bag" />
            <View style={styles.flex}>
              <Txt v="overline" c={color.text.secondary} upper>{t.alert.pickup}</Txt>
              <Txt v="h3" lines={2}>{job.outlet.name}</Txt>
              <Txt v="bodyMedium" c={color.text.secondary}>
                {t.alert.order(job.order.orderNo)} · {t.alert.items(itemCount(job.order.items))}
              </Txt>
            </View>
          </Row>
          <Divider />
          <Row style={styles.line}>
            <IconDisc name="map-pin" />
            <View style={styles.flex}>
              <Txt v="overline" c={color.text.secondary} upper>{t.alert.drop}</Txt>
              <Txt v="h3" lines={2}>{job.drop.area}</Txt>
              <Txt v="bodyMedium" c={color.text.secondary}>{t.alert.away(km(job.drop.distanceM))}</Txt>
            </View>
          </Row>
          <View style={styles.prepaid}>
            <Txt v="labelSmall" c={color.status.successFg}>{t.alert.prepaid}</Txt>
          </View>
        </Card>

        <View style={styles.actions}>
          {!live && <Txt v="bodyStrong" c={color.brand.gold500} center>{t.alert.expired}</Txt>}
          {error && <Txt v="bodyStrong" c={color.brand.gold500} center>{error}</Txt>}
          <Button title={busy ? t.alert.acknowledging : t.alert.acknowledge} variant="white" height={ACK_HEIGHT}
            loading={busy} disabled={!live} onPress={() => void onAcknowledge()} />
          <Pressable accessibilityRole="button" onPress={() => void callPhone(job.outlet.phone)} style={styles.cant} hitSlop={8}>
            <Txt v="bodyMedium" c={color.brand.silver300} center>{t.alert.cantTake}</Txt>
          </Pressable>
        </View>
      </SafeAreaView>
    </View>
  );
}

/** Spec: Acknowledge is 64 tall (56 rider target + 8). */
const ACK_HEIGHT = layout.riderMinTouchTarget + spacing.xs;

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: color.brand.purple900, zIndex: 10, elevation: 10 },
  safe: { flex: 1, paddingHorizontal: layout.screenPaddingX, paddingTop: spacing.xl, gap: spacing.lg, justifyContent: 'space-between' },
  card: { gap: spacing.sm, padding: spacing.md },
  line: { gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1, gap: spacing['2xs'] },
  prepaid: { alignSelf: 'flex-start', backgroundColor: color.status.successBg, borderRadius: radius.full, paddingHorizontal: spacing.sm, paddingVertical: spacing['2xs'] },
  actions: { gap: spacing.sm, paddingBottom: spacing.md },
  cant: { minHeight: layout.minTouchTarget, justifyContent: 'center' },
});
