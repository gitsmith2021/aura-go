import { admin } from './supabase.ts';

export type Actor = { id: string; role: string; isActive: boolean; ownerBrandIds: string[] };

/** Profile + brands the caller owns (merchant_staff with outlet_id NULL). */
export async function loadActor(userId: string): Promise<Actor | null> {
  const { data: p } = await admin.from('profiles').select('id, role, is_active').eq('id', userId).maybeSingle();
  if (!p) return null;
  const { data: staff } = await admin.from('merchant_staff').select('brand_id').eq('user_id', userId).is('outlet_id', null);
  return { id: p.id, role: p.role, isActive: p.is_active, ownerBrandIds: (staff ?? []).map((s) => s.brand_id) };
}

export const isAdmin = (a: Actor) => a.role === 'admin' && a.isActive;
export const ownsBrand = (a: Actor, brandId: string) => isAdmin(a) || (a.isActive && a.ownerBrandIds.includes(brandId));
