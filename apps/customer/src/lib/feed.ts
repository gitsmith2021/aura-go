import type { HomeOutlet } from './types';

export type Tile = 'most' | 'fast' | 'chaats' | null;
export type Segment = 'near' | 'open';
export type FeedFilters = { tile: Tile; veg: boolean; category: string; segment: Segment; query?: string };
export type FeedResult = { outlets: HomeOutlet[]; note: 'fastest' | null };

const FAST_MIN = 15;
const has = (o: HomeOutlet, re: RegExp) => o.categories.some((c) => re.test(c)) || re.test(o.cuisines ?? '');
const orderable = (o: HomeOutlet) => o.is_open && !o.is_paused;

/**
 * Home feed rules (CLAUDE.md → Design system → Home tiles):
 *  Most Ordered  → delivered orders in the last 30 days, most first
 *  Under 15 Mins → ETA ≤ 15; if none qualify, the fastest outlets with a note
 *  Chaats & Drinks → outlets with a chaat / drink category
 *  VEG → outlets that have vegetarian items · Near you → by distance · Open now → open and not paused
 * Orderable outlets always come before closed ones.
 */
export function filterFeed(all: HomeOutlet[], f: FeedFilters): FeedResult {
  let list = [...all];
  if (f.veg) list = list.filter((o) => o.has_veg);
  if (f.category && f.category !== 'All') {
    const re = new RegExp(f.category.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    list = list.filter((o) => has(o, re));
  }
  if (f.query?.trim()) {
    const q = f.query.trim().toLowerCase();
    list = list.filter((o) => `${o.brand_name} ${o.outlet_name} ${o.categories.join(' ')} ${o.cuisines ?? ''}`.toLowerCase().includes(q));
  }
  if (f.segment === 'open') list = list.filter(orderable);
  if (f.tile === 'chaats') list = list.filter((o) => has(o, /chaat|drink|juice|shake|coffee|tea/i));

  let note: FeedResult['note'] = null;
  if (f.tile === 'fast') {
    const quick = list.filter((o) => o.eta_min <= FAST_MIN);
    if (quick.length) list = quick;
    else if (list.length) note = 'fastest';
  }

  const byOpen = (a: HomeOutlet, b: HomeOutlet) => Number(orderable(b)) - Number(orderable(a));
  const secondary =
    f.tile === 'most' ? (a: HomeOutlet, b: HomeOutlet) => b.orders_30d - a.orders_30d || a.distance_m - b.distance_m
    : f.tile === 'fast' ? (a: HomeOutlet, b: HomeOutlet) => a.eta_min - b.eta_min
    : (a: HomeOutlet, b: HomeOutlet) => a.distance_m - b.distance_m;
  list.sort((a, b) => byOpen(a, b) || secondary(a, b));
  return { outlets: list, note };
}
