import { describe, expect, it } from 'vitest';
import { groupOk, unitPriceOf } from './options';
import type { MenuItem } from './types';

const dosa: MenuItem = {
  id: 'i', name: 'Ghee Roast', description: null, imageUrl: null, isVeg: true, price: 120, inStock: true,
  variants: [{ id: 'reg', name: 'Regular', priceDelta: 0 }, { id: 'fam', name: 'Family', priceDelta: 80 }],
  addonGroups: [{ id: 'g', name: 'Extras', min: 1, max: 2, addons: [{ id: 'a1', name: 'Podi', price: 15 }, { id: 'a2', name: 'Cheese', price: 40 }, { id: 'a3', name: 'Butter', price: 20 }] }],
};

describe('item options', () => {
  it('unit price = base + variant delta + add-ons', () => {
    expect(unitPriceOf(dosa, 'fam', [dosa.addonGroups[0]!.addons[1]!])).toBe(240);
    expect(unitPriceOf(dosa, null, [])).toBe(120);
  });
  it('group must stay within min/max', () => {
    const g = dosa.addonGroups[0]!;
    expect(groupOk(g, [])).toBe(false);
    expect(groupOk(g, ['a1'])).toBe(true);
    expect(groupOk(g, ['a1', 'a2', 'a3'])).toBe(false);
  });
});
