import { useState } from 'react';
import { spacing } from '@aurago/shared';
import { Button, Field } from '@/components/ui';
import { Screen } from '@/components/ui/layout';
import { must, messageOf } from '@/lib/api';
import { useSession } from '@/lib/session';
import { sb } from '@/lib/supabase';
import { t } from '@/i18n/en';

/** First-time step: the customer's name (shown to the restaurant and rider). */
export default function NameScreen() {
  const { profile, refreshProfile, signOut } = useSession();
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!profile) return;
    setBusy(true); setError(null);
    try {
      must(await sb().from('profiles').update({ full_name: name.trim() }).eq('id', profile.id).select('id'));
      await refreshProfile();                 // the root gate then opens Home
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  }

  return (
    <Screen title={t.auth.nameTitle} onBack={() => void signOut()}>
      <Field label={t.auth.nameLabel} value={name} maxLength={60} autoFocus autoCapitalize="words" autoComplete="name"
        onChangeText={setName} onSubmitEditing={save} error={error} />
      <Button title={t.auth.continue} onPress={save} disabled={name.trim().length < 2} loading={busy} style={{ marginTop: spacing.sm }} />
    </Screen>
  );
}
