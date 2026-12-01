/**
 * Decides what the location service sends, and when (pure — unit tested).
 *   On an acknowledged order:  broadcast {lat, lng} about every 5 s; update_rider_location at most every 30 s.
 *   Online and idle:           rider_heartbeat every 60 s (no location is written).
 * GPS fixes are never written to the database one by one.
 */
export const BROADCAST_EVERY_MS = 5_000;
export const LOCATION_DB_EVERY_MS = 30_000;
export const HEARTBEAT_EVERY_MS = 60_000;
/** A fix older than this is not worth sending to the customer. */
export const FIX_MAX_AGE_MS = 20_000;
/** Timers and GPS callbacks are never exact; allow them to fire a little early. */
const SLACK_MS = 500;

export type TrackerState = { lastBroadcastAt: number; lastDbAt: number };
export type Fix = { lat: number; lng: number; at: number };
export type Plan = { broadcast: boolean; db: 'location' | 'heartbeat' | null };

export const freshState = (): TrackerState => ({ lastBroadcastAt: 0, lastDbAt: 0 });

export function plan(now: number, state: TrackerState, onOrder: boolean, fix: Fix | null): Plan {
  const usable = !!fix && now - fix.at <= FIX_MAX_AGE_MS;
  if (onOrder) {
    return {
      broadcast: usable && now - state.lastBroadcastAt >= BROADCAST_EVERY_MS - SLACK_MS,
      db: usable && now - state.lastDbAt >= LOCATION_DB_EVERY_MS - SLACK_MS ? 'location'
        // no GPS fix (indoors at the restaurant): still tell the server the app is alive
        : !usable && now - state.lastDbAt >= HEARTBEAT_EVERY_MS - SLACK_MS ? 'heartbeat' : null,
    };
  }
  return { broadcast: false, db: now - state.lastDbAt >= HEARTBEAT_EVERY_MS - SLACK_MS ? 'heartbeat' : null };
}

/** State after carrying out a plan. */
export function applied(now: number, state: TrackerState, p: Plan): TrackerState {
  return { lastBroadcastAt: p.broadcast ? now : state.lastBroadcastAt, lastDbAt: p.db ? now : state.lastDbAt };
}

export function isValidFix(lat: unknown, lng: unknown): boolean {
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng)
    && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
}
