/**
 * Acknowledge countdown. The phone's clock can be minutes off on low-cost devices, so we never compare
 * the deadline with the local clock directly: the server sends its own time with every job, and we only
 * use the local clock to measure how long ago that answer arrived.
 */
export type Stamp = { ackDeadline: string; serverTime: string; receivedAt: number };

/** Whole seconds left to acknowledge (0 when the window is over or the dates are unreadable). */
export function secondsLeft(job: Stamp, nowLocal: number): number {
  const deadline = Date.parse(job.ackDeadline), server = Date.parse(job.serverTime);
  if (!Number.isFinite(deadline) || !Number.isFinite(server)) return 0;
  const serverNow = server + Math.max(0, nowLocal - job.receivedAt);
  return Math.max(0, Math.ceil((deadline - serverNow) / 1000));
}

/** 0 → 1 share of the window still left, for the countdown ring. */
export function fractionLeft(left: number, windowSeconds: number): number {
  if (windowSeconds <= 0) return 0;
  return Math.min(1, Math.max(0, left / windowSeconds));
}

/** Length of the acknowledge window in seconds (60 by default; an admin setting). */
export function windowSeconds(assignedAt: string, ackDeadline: string): number {
  const s = Math.round((Date.parse(ackDeadline) - Date.parse(assignedAt)) / 1000);
  return Number.isFinite(s) && s > 0 ? s : 60;
}
