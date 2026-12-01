// Push notifications through the Expo push service (FCM underneath).
// Pure message building lives here so it can be unit-tested; the Edge Function `push-send` does the I/O.

/** Android notification channels created by the rider app. Keep in sync with apps/rider/src/lib/notifications.ts. */
export const CHANNEL_ASSIGNMENTS = 'assignments';
export const CHANNEL_STATUS = 'status';

export type PushKind = 'assignment' | 'missed_offline';
export const pushKinds = ['assignment', 'missed_offline'] as const satisfies readonly PushKind[];

export type ExpoMessage = {
  to: string; title: string; body: string; data: Record<string, unknown>;
  channelId: string; priority: 'high' | 'default'; sound: 'default'; ttl: number;
};

// English only in Phase 1 (same wording as the rider app's i18n map). Tamil needs a per-user language first.
const text = {
  assignment: {
    title: 'New delivery assigned',
    body: (d: Record<string, unknown>) =>
      [d.outletName, d.orderNo ? `Order #${d.orderNo}` : null].filter(Boolean).join(' · ') + ' — open to acknowledge',
  },
  missed_offline: {
    title: 'You are offline',
    body: () => 'You were set offline because you missed an order. Open the app and go online again.',
  },
} as const;

/** Seconds a push stays useful. An assignment alert is worthless after its acknowledge deadline. */
export function ttlFor(kind: PushKind, data: Record<string, unknown>, nowMs: number): number {
  if (kind !== 'assignment') return 3600;
  const deadline = Date.parse(String(data.ackDeadline ?? ''));
  if (!Number.isFinite(deadline)) return 60;
  return Math.min(300, Math.max(5, Math.round((deadline - nowMs) / 1000)));
}

export function buildMessages(tokens: string[], kind: PushKind, data: Record<string, unknown>, nowMs = Date.now()): ExpoMessage[] {
  const t = text[kind];
  return tokens.map((to) => ({
    to, title: t.title, body: t.body(data), data: { ...data, kind },
    channelId: kind === 'assignment' ? CHANNEL_ASSIGNMENTS : CHANNEL_STATUS,
    priority: 'high', sound: 'default', ttl: ttlFor(kind, data, nowMs),
  }));
}

type Ticket = { status: 'ok' | 'error'; message?: string; details?: { error?: string } };

/** Tokens the push service says no longer exist (app uninstalled, token rotated) — delete them. */
export function deadTokens(tokens: string[], tickets: Ticket[]): string[] {
  return tokens.filter((_, i) => tickets[i]?.status === 'error' && tickets[i]?.details?.error === 'DeviceNotRegistered');
}
