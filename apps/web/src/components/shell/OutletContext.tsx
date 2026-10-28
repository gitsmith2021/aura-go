'use client';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { rpc, useLoad } from '@/lib/api';
import type { MyOutlet } from '@/lib/types';

type OutletState = {
  outlets: MyOutlet[];
  current: MyOutlet | null;
  select: (outletId: string) => void;
  reload: () => void;
  loading: boolean;
  /** Owner of the current outlet's brand (can edit riders and menu). */
  isOwner: boolean;
};

const Ctx = createContext<OutletState | null>(null);
const KEY = 'aurago.merchant.outlet';

function readSaved(): string | null {
  try { return window.localStorage.getItem(KEY); } catch { return null; }
}

/** Branches the signed-in merchant can manage, plus the one currently selected. */
export function OutletProvider({ children }: { children: ReactNode }) {
  const { data, loading, reload } = useLoad(() => rpc<MyOutlet[]>('my_outlets'), []);
  // Lazy initial read (client only); no effect needed.
  const [selected, setSelected] = useState<string | null>(() => (typeof window === 'undefined' ? null : readSaved()));

  const value = useMemo<OutletState>(() => {
    const outlets = data ?? [];
    const current = outlets.find((o) => o.outlet_id === selected) ?? outlets[0] ?? null;
    return {
      outlets, current, loading, reload, isOwner: !!current?.is_owner,
      select: (id) => {
        setSelected(id);
        try { window.localStorage.setItem(KEY, id); } catch { /* private mode */ }
      },
    };
  }, [data, selected, loading, reload]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useOutlet(): OutletState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useOutlet outside OutletProvider');
  return v;
}
