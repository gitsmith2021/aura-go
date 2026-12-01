import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { CartLineInput } from '@aurago/shared';

const KEY = 'aurago.cart';

/** One line in the cart. Prices here are for display only — the server re-prices everything at checkout. */
export type CartLine = CartLineInput & {
  key: string; name: string; isVeg: boolean; variantName: string | null; addonNames: string[]; unitPrice: number;
};
export type Cart = { outletId: string | null; outletName: string | null; lines: CartLine[]; notes: string };

type CartState = Cart & {
  count: number;
  displayTotal: number;
  add: (outlet: { id: string; name: string }, line: Omit<CartLine, 'key'>) => void;
  setQty: (key: string, qty: number) => void;
  setNotes: (notes: string) => void;
  clear: () => void;
  /** Quantity of an item across all its variants/add-on combinations (for the menu stepper). */
  qtyOf: (itemId: string) => number;
};

const empty: Cart = { outletId: null, outletName: null, lines: [], notes: '' };
const Ctx = createContext<CartState | null>(null);
const lineKey = (l: Pick<CartLine, 'itemId' | 'variantId' | 'addonIds'>) =>
  [l.itemId, l.variantId ?? '', [...(l.addonIds ?? [])].sort().join('+')].join('|');

/** Single-restaurant cart, persisted on the device. */
export function CartProvider({ children }: { children: ReactNode }) {
  const [cart, setCart] = useState<Cart>(empty);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => { if (raw) setCart({ ...empty, ...(JSON.parse(raw) as Cart) }); })
      .catch(() => undefined)
      .finally(() => setRestored(true));
  }, []);
  useEffect(() => {
    if (restored) void AsyncStorage.setItem(KEY, JSON.stringify(cart)).catch(() => undefined);
  }, [cart, restored]);

  const value = useMemo<CartState>(() => ({
    ...cart,
    count: cart.lines.reduce((n, l) => n + l.qty, 0),
    displayTotal: cart.lines.reduce((s, l) => s + l.unitPrice * l.qty, 0),
    add: (outlet, line) => setCart((c) => {
      const base = c.outletId === outlet.id ? c : { ...empty, outletId: outlet.id, outletName: outlet.name };
      const key = lineKey(line);
      const existing = base.lines.find((l) => l.key === key);
      const lines = existing
        ? base.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(20, l.qty + line.qty) } : l))
        : [...base.lines, { ...line, key }];
      return { ...base, lines };
    }),
    setQty: (key, qty) => setCart((c) => {
      const lines = qty <= 0 ? c.lines.filter((l) => l.key !== key) : c.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(20, qty) } : l));
      return lines.length ? { ...c, lines } : empty;
    }),
    setNotes: (notes) => setCart((c) => ({ ...c, notes: notes.slice(0, 300) })),
    clear: () => setCart(empty),
    qtyOf: (itemId) => cart.lines.filter((l) => l.itemId === itemId).reduce((n, l) => n + l.qty, 0),
  }), [cart]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useCart(): CartState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCart outside CartProvider');
  return v;
}
