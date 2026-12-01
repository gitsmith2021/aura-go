/** Deep links for the rider's two outside actions: turn-by-turn directions and phone calls (pure — unit tested). */

type Point = { lat: number; lng: number };
const coord = (n: number) => n.toFixed(6);

/** Opens Google Maps straight into two-wheeler navigation. */
export const googleNavUrl = (p: Point) => `google.navigation:q=${coord(p.lat)},${coord(p.lng)}&mode=l`;

/** Fallback when the Google Maps app is missing or disabled: works in any browser or maps app. */
export const mapsWebUrl = (p: Point) =>
  `https://www.google.com/maps/dir/?api=1&destination=${coord(p.lat)},${coord(p.lng)}&travelmode=two-wheeler`;

/** "919876543210", "+91 98765 43210" or "98765 43210" → "tel:+919876543210". Null when it is not a phone number. */
export function telUrl(phone: string | null | undefined): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  if (digits.length === 10) return `tel:+91${digits}`;
  if (digits.length >= 11 && digits.length <= 13) return `tel:+${digits}`;
  return null;
}
