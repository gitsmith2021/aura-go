import { describe, expect, it } from 'vitest';
import { filterFeed, type FeedFilters } from './feed';
import type { HomeOutlet } from './types';

const o = (name: string, p: Partial<HomeOutlet>): HomeOutlet => ({
  outlet_id: name, brand_id: name, brand_name: name, outlet_name: name, cover_url: null, distance_m: 1000, eta_min: 20,
  delivery_fee: 30, min_order_value: 100, is_open: true, is_paused: false, orders_30d: 0, categories: ['Tiffin'],
  has_veg: true, all_veg: true, cuisines: 'Tiffin', ...p,
});
const base: FeedFilters = { tile: null, veg: false, category: 'All', segment: 'near' };
const names = (r: { outlets: HomeOutlet[] }) => r.outlets.map((x) => x.outlet_name);

const feed = [
  o('Amudham', { distance_m: 1100, eta_min: 19, orders_30d: 40, categories: ['Tiffin', 'Meals', 'Chaats & Drinks'] }),
  o('Thendral', { distance_m: 6800, eta_min: 36, orders_30d: 90, categories: ['Biryani', 'Chettinad Specials'], all_veg: false }),
  o('Closed Cafe', { distance_m: 300, eta_min: 16, is_open: false, categories: ['Coffee'] }),
  o('Paused Mess', { distance_m: 500, eta_min: 17, is_paused: true, categories: ['Meals'], has_veg: false, all_veg: false }),
];

describe('Home feed filters', () => {
  it('Near you: orderable outlets first, then by distance', () => {
    expect(names(filterFeed(feed, base))).toEqual(['Amudham', 'Thendral', 'Closed Cafe', 'Paused Mess']);
  });
  it('Open now hides closed and paused outlets', () => {
    expect(names(filterFeed(feed, { ...base, segment: 'open' }))).toEqual(['Amudham', 'Thendral']);
  });
  it('Most Ordered sorts by 30-day orders', () => {
    expect(names(filterFeed(feed, { ...base, tile: 'most', segment: 'open' }))).toEqual(['Thendral', 'Amudham']);
  });
  it('Under 15 Mins falls back to the fastest with a note when nothing qualifies', () => {
    const r = filterFeed(feed, { ...base, tile: 'fast', segment: 'open' });
    expect(r.note).toBe('fastest');
    expect(names(r)).toEqual(['Amudham', 'Thendral']);
  });
  it('Under 15 Mins keeps only quick outlets when some qualify', () => {
    const r = filterFeed([...feed, o('Quick Idli', { eta_min: 14 })], { ...base, tile: 'fast' });
    expect(r.note).toBeNull();
    expect(names(r)).toEqual(['Quick Idli']);
  });
  it('Chaats & Drinks matches chaat/drink/coffee categories', () => {
    expect(names(filterFeed(feed, { ...base, tile: 'chaats' }))).toEqual(['Amudham', 'Closed Cafe']);
  });
  it('VEG hides outlets without vegetarian items', () => {
    expect(names(filterFeed(feed, { ...base, veg: true }))).not.toContain('Paused Mess');
  });
  it('category tab and search query', () => {
    expect(names(filterFeed(feed, { ...base, category: 'Biryani' }))).toEqual(['Thendral']);
    expect(names(filterFeed(feed, { ...base, query: 'amud' }))).toEqual(['Amudham']);
  });
});
