import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from './supabase';
import type { Profile } from './types';

type SessionState = { loading: boolean; session: Session | null; profile: Profile | null };

const Ctx = createContext<SessionState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data } = await sb().from('profiles').select('id, role, full_name, phone, is_active').eq('id', userId).maybeSingle();
  return (data as Profile | null) ?? null;
}

/** Phone-OTP session and the signed-in profile. Signing out lives in RiderProvider (it must go offline first). */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>({ loading: true, session: null, profile: null });

  useEffect(() => {
    const client = sb();
    const apply = async (session: Session | null) => {
      const profile = session ? await fetchProfile(session.user.id) : null;
      setState({ loading: false, session, profile });
    };
    client.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      // Token refreshes happen hourly in the background; they do not change who is signed in.
      if (event === 'TOKEN_REFRESHED') { setState((s) => ({ ...s, session })); return; }
      void apply(session);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return <Ctx.Provider value={state}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}
