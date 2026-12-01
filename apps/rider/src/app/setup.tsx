import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import { useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, View } from 'react-native';
import { color, layout, radius, spacing } from '@aurago/shared';
import { Button, Card, Icon, IconDisc, Row, Txt, type IconName } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { startAlert, stopAlert } from '@/lib/alertSound';
import { notificationsAllowed, requestNotifications } from '@/lib/notifications';
import { GUIDE_ORDER, guideFor, type GuideKey } from '@/lib/phone';
import { useRider } from '@/lib/rider';
import { locationAllowed, requestBackgroundLocation, requestForegroundLocation } from '@/lib/tracking';
import { t } from '@/i18n/en';

const BATTERY_KEY = 'aurago.rider.batteryDone';
type Perms = { location: boolean; background: boolean; notifications: boolean };

/** Phone setup: permissions, battery settings for this phone's maker, and a test of the alert sound. */
export default function SetupScreen() {
  const { recheckSetup } = useRider();
  const [perms, setPerms] = useState<Perms | null>(null);
  const [denied, setDenied] = useState<keyof Perms | null>(null);
  const [batteryDone, setBatteryDone] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [ringing, setRinging] = useState(false);
  const mine = guideFor(Device.manufacturer);

  const check = useCallback(async () => {
    const [loc, notif] = await Promise.all([locationAllowed(), notificationsAllowed()]);
    setPerms({ location: loc.foreground, background: loc.background, notifications: notif });
  }, []);

  // On open, and whenever the rider comes back from the Settings app.
  useFocusEffect(useCallback(() => {
    void check();
    void AsyncStorage.getItem(BATTERY_KEY).then((v) => setBatteryDone(v === '1'));
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') void check(); });
    return () => { sub.remove(); stopAlert(); void recheckSetup(); };
  }, [check, recheckSetup]));

  async function ask(which: keyof Perms) {
    setDenied(null);
    const ok = which === 'location' ? await requestForegroundLocation()
      : which === 'background' ? await requestBackgroundLocation()
      : await requestNotifications();
    if (!ok) setDenied(which);
    await check();
  }

  async function toggleBattery() {
    const next = !batteryDone;
    setBatteryDone(next);
    await AsyncStorage.setItem(BATTERY_KEY, next ? '1' : '0');
  }

  function toggleSound() {
    if (ringing) { stopAlert(); setRinging(false); return; }
    setRinging(true);
    void startAlert();
  }

  return (
    <Screen title={t.setup.title}>
      <StatusBar style="dark" />
      <Txt v="bodyLarge" c={color.text.secondary}>{t.setup.intro}</Txt>

      <Step icon="map-pin" title={t.setup.location} body={t.setup.locationBody} done={!!perms?.location}
        denied={denied === 'location'} onAllow={() => void ask('location')} />
      <Step icon="navigation" title={t.setup.background} body={t.setup.backgroundBody} done={!!perms?.background}
        denied={denied === 'background'} blocked={!perms?.location ? t.setup.needsLocationFirst : undefined}
        onAllow={() => void ask('background')} />
      <Step icon="bell" title={t.setup.notifications} body={t.setup.notificationsBody} done={!!perms?.notifications}
        denied={denied === 'notifications'} onAllow={() => void ask('notifications')} />

      <Card style={{ gap: spacing.sm }}>
        <StepHead icon="battery-charging" title={t.setup.battery} done={batteryDone} />
        <Txt v="bodyMedium" c={color.text.secondary}>{t.setup.batteryBody}</Txt>
        <Guide which={mine} label={t.setup.yourPhone} />
        <Row style={{ gap: spacing.sm }}>
          <Button title={t.common.openSettings} icon="settings" variant="secondary" size="L" style={{ flex: 1 }}
            onPress={() => void Linking.openSettings()} />
          <Button title={batteryDone ? t.setup.allowed : t.setup.markDone} icon={batteryDone ? 'check' : undefined}
            variant={batteryDone ? 'secondary' : 'primary'} size="L" style={{ flex: 1 }} onPress={() => void toggleBattery()} />
        </Row>
        <Pressable accessibilityRole="button" onPress={() => setShowOther((s) => !s)} style={styles.more}>
          <Txt v="bodyStrong" c={color.text.brand}>{showOther ? t.setup.hideOther : t.setup.showOther}</Txt>
          <Icon name={showOther ? 'chevron-up' : 'chevron-down'} size={20} tint={color.text.brand} />
        </Pressable>
        {showOther && GUIDE_ORDER.filter((g) => g !== mine).map((g) => <Guide key={g} which={g} />)}
      </Card>

      <Card style={{ gap: spacing.sm }}>
        <StepHead icon="volume-2" title={t.setup.testSound} />
        <Txt v="bodyMedium" c={color.text.secondary}>{t.setup.testSoundBody}</Txt>
        <Button title={ringing ? t.setup.stopSound : t.setup.testSound} icon={ringing ? 'square' : 'play'}
          variant={ringing ? 'secondary' : 'primary'} onPress={toggleSound} />
      </Card>
    </Screen>
  );
}

function StepHead({ icon, title, done }: { icon: IconName; title: string; done?: boolean }) {
  return (
    <Row style={{ gap: spacing.sm }}>
      <IconDisc name={icon} />
      <Txt v="h3" style={{ flex: 1 }}>{title}</Txt>
      {done && (
        <Row style={styles.doneChip}>
          <Icon name="check" size={16} tint={color.status.successFg} />
          <Txt v="labelSmall" c={color.status.successFg}>{t.setup.allowed}</Txt>
        </Row>
      )}
    </Row>
  );
}

function Step({ icon, title, body, done, denied, blocked, onAllow }: {
  icon: IconName; title: string; body: string; done: boolean; denied: boolean; blocked?: string; onAllow: () => void;
}) {
  return (
    <Card style={{ gap: spacing.sm }}>
      <StepHead icon={icon} title={title} done={done} />
      <Txt v="bodyMedium" c={color.text.secondary}>{body}</Txt>
      {!done && (blocked
        ? <Txt v="bodyStrong" c={color.status.warningFg}>{blocked}</Txt>
        : <Button title={t.setup.allow} size="L" onPress={onAllow} />)}
      {!done && denied && (
        <View style={{ gap: spacing.xs }}>
          <Txt v="bodyStrong" c={color.status.errorFg}>{t.setup.denied}</Txt>
          <Button title={t.common.openSettings} icon="settings" variant="secondary" size="L" onPress={() => void Linking.openSettings()} />
        </View>
      )}
    </Card>
  );
}

function Guide({ which, label }: { which: GuideKey; label?: string }) {
  const g = t.setup.guides[which];
  return (
    <View style={styles.guide}>
      {label && <Txt v="overline" c={color.text.brand} upper>{label}</Txt>}
      <Txt v="bodyStrong">{g.name}</Txt>
      {g.steps.map((s, i) => (
        <Row key={i} style={{ gap: spacing.xs, alignItems: 'flex-start' }}>
          <Txt v="bodyStrong" c={color.text.brand}>{i + 1}.</Txt>
          <Txt v="bodyMedium" style={{ flex: 1 }}>{s}</Txt>
        </Row>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  doneChip: { gap: spacing['2xs'], backgroundColor: color.status.successBg, borderRadius: radius.full, paddingHorizontal: spacing.xs, paddingVertical: spacing['2xs'] },
  guide: { gap: spacing.xs, backgroundColor: color.surface.canvas, borderRadius: radius.md, padding: spacing.sm },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing['2xs'], minHeight: layout.minTouchTarget },
});
