/** Which battery-settings guide fits this phone (pure — unit tested). Keys match t.setup.guides. */
export type GuideKey = 'xiaomi' | 'oppo' | 'vivo' | 'other';

export const GUIDE_ORDER: GuideKey[] = ['xiaomi', 'oppo', 'vivo', 'other'];

export function guideFor(manufacturer: string | null | undefined): GuideKey {
  const m = (manufacturer ?? '').toLowerCase();
  if (/xiaomi|redmi|poco/.test(m)) return 'xiaomi';
  if (/oppo|realme|oneplus/.test(m)) return 'oppo';
  if (/vivo|iqoo/.test(m)) return 'vivo';
  return 'other';
}
