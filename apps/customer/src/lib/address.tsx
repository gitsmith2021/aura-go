import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { rpc } from './api';
import { useSession } from './session';
import type { SavedAddress } from './types';

const KEY = 'aurago.address';

type AddressState = {
  addresses: SavedAddress[];
  current: SavedAddress | null;
  loading: boolean;
  select: (id: string) => void;
  reload: () => Promise<void>;
};

const Ctx = createContext<AddressState | null>(null);

/** Saved addresses + the one Home/menu/checkout use. Remembers the choice on the device. */
export function AddressProvider({ children }: { children: ReactNode }) {
  const { session } = useSession();
  const [addresses, setAddresses] = useState<SavedAddress[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => (session
    ? Promise.all([rpc<SavedAddress[]>('my_addresses'), AsyncStorage.getItem(KEY).catch(() => null)])
    : Promise.resolve([[] as SavedAddress[], null] as const)), [session]);
  const apply = useCallback(([list, saved]: readonly [SavedAddress[] | null, string | null]) => {
    setAddresses(list ?? []);
    setSelectedId((cur) => cur ?? saved);
  }, []);

  const reload = useCallback(async () => {
    try { apply(await fetchAll()); } catch { /* keep what we had */ } finally { setLoading(false); }
  }, [fetchAll, apply]);

  useEffect(() => {
    let alive = true;
    fetchAll()
      .then((r) => { if (alive) apply(r); })
      .catch(() => undefined)
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [fetchAll, apply]);

  const value = useMemo<AddressState>(() => ({
    addresses, loading, reload,
    current: addresses.find((a) => a.id === selectedId) ?? addresses.find((a) => a.is_default) ?? addresses[0] ?? null,
    select: (id) => { setSelectedId(id); void AsyncStorage.setItem(KEY, id).catch(() => undefined); },
  }), [addresses, selectedId, loading, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAddress(): AddressState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAddress outside AddressProvider');
  return v;
}
