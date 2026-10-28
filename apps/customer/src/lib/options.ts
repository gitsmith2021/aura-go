import type { MenuAddon, MenuAddonGroup, MenuItem } from './types';

/** Pure helpers (unit-tested): price and validity of a choice. Display only — the server re-prices. */
export const unitPriceOf = (item: MenuItem, variantId: string | null, addons: MenuAddon[]) =>
  item.price + (item.variants.find((v) => v.id === variantId)?.priceDelta ?? 0) + addons.reduce((s, a) => s + a.price, 0);
export const groupOk = (g: MenuAddonGroup, picked: string[]) => {
  const n = g.addons.filter((a) => picked.includes(a.id)).length;
  return n >= g.min && n <= g.max;
};

