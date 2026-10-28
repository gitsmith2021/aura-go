import { useState } from 'react';
import { View } from 'react-native';
import * as Location from 'expo-location';
import { router } from 'expo-router';
import { color, spacing } from '@aurago/shared';
import { Button, Chip, Field, Note, Row, Txt } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { messageOf, rpc } from '@/lib/api';
import { useAddress } from '@/lib/address';
import { t } from '@/i18n/en';

type Pos = { lat: number; lng: number };

/**
 * New address. The pin comes from the phone's GPS (prefilling the fields by reverse geocoding);
 * if the customer types an address elsewhere, we geocode the typed address on save.
 * An Ola Maps picker replaces this when the key arrives.
 */
export default function NewAddress() {
  const { reload, select } = useAddress();
  const [pos, setPos] = useState<Pos | null>(null);
  const [locating, setLocating] = useState(false);
  const [label, setLabel] = useState(t.address.labels[0]!);
  const [f, setF] = useState({ line1: '', line2: '', landmark: '', city: '', pincode: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((cur) => ({ ...cur, [k]: v }));

  async function locate() {
    setLocating(true); setError(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (!perm.granted) { setError(t.address.permission); return; }
      const here = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const p = { lat: here.coords.latitude, lng: here.coords.longitude };
      setPos(p);
      const [g] = await Location.reverseGeocodeAsync({ latitude: p.lat, longitude: p.lng }).catch(() => []);
      if (g) {
        setF((cur) => ({
          line1: cur.line1 || [g.name !== g.street ? g.name : null, g.street].filter(Boolean).join(', '),
          line2: cur.line2 || g.district || g.subregion || '',
          landmark: cur.landmark,
          city: cur.city || g.city || '',
          pincode: cur.pincode || (g.postalCode ?? ''),
        }));
      }
    } catch (e) { setError(messageOf(e)); }
    finally { setLocating(false); }
  }

  async function save() {
    setBusy(true); setError(null);
    try {
      let p = pos;
      if (!p) {
        const [hit] = await Location.geocodeAsync([f.line1, f.line2, f.city, f.pincode, 'India'].filter(Boolean).join(', ')).catch(() => []);
        if (!hit) { setError(t.address.needLocation); return; }
        p = { lat: hit.latitude, lng: hit.longitude };
      }
      const id = await rpc<string>('save_address', {
        p_id: null, p_label: label, p_line1: f.line1.trim(), p_line2: f.line2.trim() || null, p_landmark: f.landmark.trim() || null,
        p_city: f.city.trim(), p_pincode: f.pincode.trim(), p_lat: p.lat, p_lng: p.lng, p_default: false,
      });
      await reload();
      select(id);
      router.back();
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  const valid = f.line1.trim().length >= 3 && f.city.trim().length >= 2 && /^[1-9]\d{5}$/.test(f.pincode.trim());

  return (
    <Screen title={t.address.newTitle} footer={<Button title={t.address.save} onPress={save} loading={busy} disabled={!valid} />}>
      <Button title={pos ? t.address.located : locating ? t.address.locating : t.address.useLocation}
        icon={pos ? 'check-circle' : 'crosshair'} variant="secondary" onPress={locate} loading={locating} />
      <View style={{ gap: spacing.xs }}>
        <Txt v="labelSmall" c={color.text.secondary}>{t.address.label}</Txt>
        <Row style={{ gap: spacing.xs }}>
          {t.address.labels.map((l) => <Chip key={l} label={l} selected={label === l} onPress={() => setLabel(l)} />)}
        </Row>
      </View>
      <Field label={t.address.line1} value={f.line1} onChangeText={set('line1')} maxLength={120} autoComplete="street-address" />
      <Field label={t.address.line2} value={f.line2} onChangeText={set('line2')} maxLength={120} />
      <Field label={t.address.landmark} value={f.landmark} onChangeText={set('landmark')} maxLength={80} />
      <Row style={{ gap: spacing.sm, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Field label={t.address.city} value={f.city} onChangeText={set('city')} maxLength={60} /></View>
        <View style={{ flex: 1 }}>
          <Field label={t.address.pincode} value={f.pincode} onChangeText={(v) => set('pincode')(v.replace(/\D/g, ''))}
            maxLength={6} keyboardType="number-pad" autoComplete="postal-code" />
        </View>
      </Row>
      {error && <Note tone="error">{error}</Note>}
    </Screen>
  );
}
