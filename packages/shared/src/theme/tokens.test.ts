import { describe, expect, it } from 'vitest';
import { radius, layout, color } from './tokens';

describe('design tokens', () => {
  it('keeps radii tight (max 16 except full)', () => {
    const { full, ...rest } = radius;
    expect(Math.max(...Object.values(rest))).toBeLessThanOrEqual(16);
    expect(full).toBe(999);
  });
  it('bottom nav matches the spec', () => {
    expect(layout.bottomNav).toEqual({ height: 60, inset: 16, iconSize: 24 });
    expect(layout.bottomNavClearance).toBe(96);
  });
  it('uses brand purple-900 for dark bands', () => {
    expect(color.brand.purple900).toBe('#2A0E45');
  });
});
