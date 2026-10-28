'use client';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { sb } from './supabase';
import type { Profile } from './types';

type SessionState = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<SessionState | null>(null);

async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data } = await sb().from('profiles').select('id, role, full_name, phone, is_active').eq('id', userId).maybeSingle();
  return (data as Profile | null) ?? null;
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ loading: boolean; session: Session | null; profile: Profile | null }>({
    loading: true, session: null, profile: null,
  });

  useEffect(() => {
    const client = sb();
    const apply = async (session: Session | null) => {
      const profile = session ? await fetchProfile(session.user.id) : null;
      setState({ loading: false, session, profile });
    };
    client.auth.getSession().then(({ data }) => apply(data.session));
    const { data: sub } = client.auth.onAuthStateChange((_event, session) => { void apply(session); });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value: SessionState = {
    ...state,
    refreshProfile: async () => {
      if (!state.session) return;
      const profile = await fetchProfile(state.session.user.id);
      setState((s) => ({ ...s, profile }));
    },
    signOut: async () => { await sb().auth.signOut(); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession(): SessionState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSession outside SessionProvider');
  return v;
}

export const isMerchant = (p: Profile | null) => p?.role === 'merchant_owner' || p?.role === 'merchant_manager';
export const isAdminRole = (p: Profile | null) => p?.role === 'admin';
