// deno test supabase/functions/_shared/push.test.ts
import { buildMessages, CHANNEL_ASSIGNMENTS, CHANNEL_STATUS, deadTokens, ttlFor } from './push.ts';

const eq = (a: unknown, b: unknown, msg: string) => { if (a !== b) throw new Error(`${msg}: ${a} !== ${b}`); };
const now = Date.parse('2026-11-14T10:00:00Z');

Deno.test('assignment push: high priority, alert channel, expires with the acknowledge window', () => {
  const [m] = buildMessages(['ExponentPushToken[a]'], 'assignment',
    { assignmentId: 'as1', orderId: 'o1', orderNo: 42, outletName: 'Amudham — Anna Nagar', ackDeadline: '2026-11-14T10:00:45Z' }, now);
  eq(m.to, 'ExponentPushToken[a]', 'token');
  eq(m.channelId, CHANNEL_ASSIGNMENTS, 'channel');
  eq(m.priority, 'high', 'priority');
  eq(m.ttl, 45, 'ttl = seconds left to acknowledge');
  eq(m.body, 'Amudham — Anna Nagar · Order #42 — open to acknowledge', 'body');
  eq(m.data.kind, 'assignment', 'kind in data');
  eq(m.data.assignmentId, 'as1', 'assignment id in data');
});

Deno.test('assignment ttl is clamped and survives a bad deadline', () => {
  eq(ttlFor('assignment', { ackDeadline: '2026-11-14T09:59:00Z' }, now), 5, 'already late → minimum');
  eq(ttlFor('assignment', { ackDeadline: '2026-11-14T11:00:00Z' }, now), 300, 'far away → maximum');
  eq(ttlFor('assignment', {}, now), 60, 'missing deadline → default window');
});

Deno.test('missed-order push goes to the status channel, one message per device', () => {
  const ms = buildMessages(['t1', 't2'], 'missed_offline', { orderId: 'o1' }, now);
  eq(ms.length, 2, 'two devices');
  eq(ms[0].channelId, CHANNEL_STATUS, 'channel');
  eq(ms[1].title, 'You are offline', 'title');
});

Deno.test('only unregistered devices are removed', () => {
  const dead = deadTokens(['t1', 't2', 't3'], [
    { status: 'ok' },
    { status: 'error', details: { error: 'DeviceNotRegistered' } },
    { status: 'error', details: { error: 'MessageRateExceeded' } },
  ]);
  eq(dead.join(','), 't2', 'dead tokens');
});
