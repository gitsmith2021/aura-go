-- =====================================================================
-- Core-logic tests (staging, needs supabase/seed.sql).
-- Pricing, serviceability, checkout → order, state machine, OTP delivery,
-- refunds, timers, manual assignment. Runs in one transaction, rolled back.
--   psql "$STAGING_DB_URL" -f supabase/tests/core_logic.sql   → every row ok = t
-- =====================================================================
begin;

create temp table _r (n serial, name text, ok boolean, got text) on commit drop;
grant all on _r to authenticated, anon;
grant usage on sequence _r_n_seq to authenticated, anon;
create temp table _v (k text primary key, v text) on commit drop;   -- values carried between steps
grant all on _v to authenticated, anon;

create function pg_temp.login(uid uuid) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
    case when uid is null then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end, true);
  if uid is not null then execute 'set local role authenticated'; end if;
end $f$;
create function pg_temp.check(name text, ok boolean, got text default null) returns void language sql as
  $f$ insert into _r (name, ok, got) values (name, coalesce(ok, false), got) $f$;
-- Error code raised by a statement, or NULL when it succeeds
create function pg_temp.err(q text) returns text language plpgsql as
  $f$ begin execute q; return null; exception when others then return sqlerrm; end $f$;
-- First column of the first row as text
create function pg_temp.val(q text) returns text language plpgsql as
  $f$ declare r text; begin execute q into r; return r; end $f$;
create function pg_temp.put(k text, v text) returns void language sql as
  $f$ insert into _v values (k, v) on conflict (k) do update set v = excluded.v $f$;
create function pg_temp.get(k text) returns text language sql as $f$ select v from _v where k = $1 $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- A known open time for every seeded outlet: 28 Oct 2026, 13:00 IST
select pg_temp.put('open_at', '2026-10-28 13:00:00+05:30');

-- ===================== Pricing (service) =====================
select pg_temp.login(null);
select pg_temp.put('q1', public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000001","variantId":"00000000-0000-4000-d300-000000000001","addonIds":["00000000-0000-4000-d500-000000000001"],"qty":1},
    {"itemId":"00000000-0000-4000-d200-000000000002","qty":2},
    {"itemId":"00000000-0000-4000-d200-000000000007","qty":1}]', pg_temp.get('open_at')::timestamptz)::text);
select pg_temp.check('pricing: item total 130 + 160 + 35 = 325', (pg_temp.get('q1')::jsonb->>'itemTotal')::numeric = 325, pg_temp.get('q1')::jsonb->>'itemTotal');
select pg_temp.check('pricing: delivery fee base slab 30 (≈1.1 km)', (pg_temp.get('q1')::jsonb->>'deliveryFee')::numeric = 30, pg_temp.get('q1')::jsonb->>'deliveryFee');
select pg_temp.check('pricing: GST 5% = 16.25', (pg_temp.get('q1')::jsonb->>'taxTotal')::numeric = 16.25);
select pg_temp.check('pricing: grand total 376.25', (pg_temp.get('q1')::jsonb->>'grandTotal')::numeric = 376.25, pg_temp.get('q1')::jsonb->>'grandTotal');
select pg_temp.check('pricing: commission 15% of items = 48.75', (pg_temp.get('q1')::jsonb->>'commissionAmount')::numeric = 48.75);
select pg_temp.check('pricing: add-on priced into unit (110 + 20)',
  (pg_temp.get('q1')::jsonb->'lines'->0->>'unitPrice')::numeric = 130);

select pg_temp.put('q2', public.price_cart_svc(
  '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000003', '00000000-0000-4000-f200-000000000002',
  '[{"itemId":"00000000-0000-4000-d200-000000000011","variantId":"00000000-0000-4000-d300-000000000012","addonIds":["00000000-0000-4000-d500-000000000011"],"qty":1}]',
  pg_temp.get('open_at')::timestamptz)::text);
select pg_temp.check('pricing: variant + add-on (240 + 140 + 15 = 395)', (pg_temp.get('q2')::jsonb->>'itemTotal')::numeric = 395, pg_temp.get('q2')::jsonb->>'itemTotal');
select pg_temp.check('pricing: per-km slab beyond 3 km (≈6.8 km → 30 + 4×8 = 62)',
  (pg_temp.get('q2')::jsonb->>'deliveryFee')::numeric = 62, pg_temp.get('q2')::jsonb->>'deliveryFee');
select pg_temp.check('pricing: commission uses brand rate (18%)', (pg_temp.get('q2')::jsonb->>'commissionAmount')::numeric = 71.10);

select pg_temp.check('pricing: branch price override (T. Nagar meals 170)',
  (public.price_cart_svc('00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-f200-000000000002',
    '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]', pg_temp.get('open_at')::timestamptz)->>'itemTotal')::numeric = 170);

select pg_temp.check('pricing error: variant required', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000001","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'VARIANT_REQUIRED');
select pg_temp.check('pricing error: out of stock at this branch', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-f200-000000000002',
  '[{"itemId":"00000000-0000-4000-d200-000000000008","qty":1},{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'ITEM_OUT_OF_STOCK');
select pg_temp.check('pricing error: item from another brand', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000014","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'ITEM_UNAVAILABLE');
select pg_temp.check('pricing error: address outside delivery radius', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000003', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000014","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'OUT_OF_DELIVERY_AREA');
select pg_temp.check('pricing error: outlet closed (03:00 IST)', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000002","qty":2}]', '2026-10-28 03:00+05:30')$q$) = 'OUTLET_CLOSED');
select pg_temp.check('pricing error: below minimum order (₹60 < ₹150)', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000003', '00000000-0000-4000-f200-000000000002',
  '[{"itemId":"00000000-0000-4000-d200-000000000016","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'BELOW_MIN_ORDER');
select pg_temp.check('pricing error: add-on belonging to another item', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000002","addonIds":["00000000-0000-4000-d500-000000000001"],"qty":2}]', '2026-10-28 13:00+05:30')$q$) = 'INVALID_ADDON');
select pg_temp.check('pricing error: someone else''s address', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-f200-000000000002',
  '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]', '2026-10-28 13:00+05:30')$q$) = 'ADDRESS_NOT_FOUND');
select pg_temp.check('pricing error: quantity 0', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000002","qty":0}]', '2026-10-28 13:00+05:30')$q$) = 'INVALID_QUANTITY');
select pg_temp.check('pricing error: empty cart', pg_temp.err($q$select public.price_cart_svc(
  '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001', '[]')$q$) = 'CART_EMPTY');

-- ===================== Serviceability + quote as a customer =====================
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('serviceable: Priya (Anna Nagar West) gets Anna Nagar only',
  pg_temp.val('select string_agg(outlet_name, '','') from public.serviceable_outlets(13.0905, 80.2015)') = 'Amudham — Anna Nagar',
  pg_temp.val('select string_agg(outlet_name, '','') from public.serviceable_outlets(13.0905, 80.2015)'));
select pg_temp.login('00000000-0000-4000-a000-000000000022');
select pg_temp.check('serviceable: Arun (T. Nagar) gets T. Nagar + Velachery, nearest first',
  pg_temp.val('select string_agg(outlet_name, '','') from public.serviceable_outlets(13.0400, 80.2370)') = 'Amudham — T. Nagar,Thendral — Velachery',
  pg_temp.val('select string_agg(outlet_name, '','') from public.serviceable_outlets(13.0400, 80.2370)'));
select pg_temp.check('serviceable: Most Ordered count (T. Nagar has 1 delivered)',
  pg_temp.val($q$select orders_30d from public.serviceable_outlets(13.0400, 80.2370) where outlet_name = 'Amudham — T. Nagar'$q$) = '1');
select pg_temp.check('quote (customer RPC): hides commission',
  pg_temp.val($q$select (public.quote_cart('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-f200-000000000002',
     '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]') ? 'commissionAmount')::text$q$) is distinct from 'true');
select pg_temp.check('quote (customer RPC): cannot price with another customer''s address',
  pg_temp.err($q$select public.quote_cart('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-f200-000000000001',
     '[{"itemId":"00000000-0000-4000-d200-000000000002","qty":2}]')$q$) = 'ADDRESS_NOT_FOUND');
select pg_temp.check('customer: cannot call service pricing directly',
  pg_temp.err($q$select public.price_cart_svc('00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002',
     '00000000-0000-4000-f200-000000000002', '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]')$q$) is not null);
select pg_temp.check('customer: cannot finalize a checkout (fake payment)',
  pg_temp.err($q$select public.finalize_checkout_svc('order_x', 'pay_x', 100, '{}')$q$) is not null);

-- ===================== Checkout → paid order (service, as the webhook would) =====================
-- The seed outlets close at 22:30/23:00 IST; make every day open all day for these steps.
select pg_temp.login(null);
update public.outlet_hours set opens_at = '00:00', closes_at = '23:59:59';
-- Round-robin only picks riders whose app sent a heartbeat in the last 3 minutes.
update public.riders set last_seen_at = now() where is_online;
select pg_temp.put('ch1', (public.create_checkout_svc('00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001',
  '00000000-0000-4000-f200-000000000001',
  '[{"itemId":"00000000-0000-4000-d200-000000000003","qty":2},{"itemId":"00000000-0000-4000-d200-000000000007","qty":2}]', 'Less spicy')).id::text);
update public.checkouts set razorpay_order_id = 'order_TEST_CH1' where id = pg_temp.get('ch1')::uuid;
select pg_temp.check('checkout: priced on server (2×95 + 2×35 = 260 → 260+30+5+13 = 308)',
  pg_temp.val($q$select grand_total from public.checkouts where razorpay_order_id = 'order_TEST_CH1'$q$)::numeric = 308,
  pg_temp.val($q$select grand_total from public.checkouts where razorpay_order_id = 'order_TEST_CH1'$q$));
select pg_temp.check('webhook: wrong amount is refused',
  pg_temp.err($q$select public.finalize_checkout_svc('order_TEST_CH1', 'pay_TEST_CH1', 100, '{}')$q$) = 'AMOUNT_MISMATCH');
select pg_temp.put('o1', public.finalize_checkout_svc('order_TEST_CH1', 'pay_TEST_CH1', 30800, '{"event":"payment.captured"}')::text);
select pg_temp.check('webhook: creates a placed order', pg_temp.val(format('select status from public.orders where id = %L', pg_temp.get('o1'))) = 'placed');
select pg_temp.check('webhook: copies 2 priced lines', pg_temp.val(format('select count(*) from public.order_items where order_id = %L', pg_temp.get('o1'))) = '2');
select pg_temp.check('webhook: records payment as paid', pg_temp.val(format($q$select count(*) from public.payments where order_id = %L and status = 'paid'$q$, pg_temp.get('o1'))) = '1');
select pg_temp.check('webhook: generates a 4-digit OTP', pg_temp.val(format('select delivery_otp from public.order_otps where order_id = %L', pg_temp.get('o1'))) ~ '^\d{4}$');
select pg_temp.check('webhook: duplicate delivery returns same order, no duplicates',
  public.finalize_checkout_svc('order_TEST_CH1', 'pay_TEST_CH1', 30800, '{}')::text = pg_temp.get('o1')
  and pg_temp.val(format('select count(*) from public.payments where order_id = %L', pg_temp.get('o1'))) = '1');
select pg_temp.check('webhook: unknown Razorpay order refused',
  pg_temp.err($q$select public.finalize_checkout_svc('order_NOPE', 'pay_x', 100, '{}')$q$) = 'CHECKOUT_NOT_FOUND');

-- ===================== State machine =====================
select pg_temp.login('00000000-0000-4000-a000-000000000021');   -- customer
select pg_temp.check('customer cannot accept own order',
  pg_temp.err(format($q$select public.order_transition(%L, 'accepted')$q$, pg_temp.get('o1'))) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000003');   -- T. Nagar manager
select pg_temp.check('other-branch manager cannot accept',
  pg_temp.err(format($q$select public.order_transition(%L, 'accepted')$q$, pg_temp.get('o1'))) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- owner
select pg_temp.put('t1', public.order_transition(pg_temp.get('o1')::uuid, 'accepted')::text);
select pg_temp.check('owner accepts → round-robin picks free rider Karthik (Murugan is busy)',
  pg_temp.get('t1')::jsonb->>'riderId' = '00000000-0000-4000-a000-000000000012', pg_temp.get('t1'));
select pg_temp.check('accept writes a status event',
  pg_temp.val(format($q$select count(*) from public.order_status_events where order_id = %L and to_status = 'accepted'$q$, pg_temp.get('o1'))) = '1');
select pg_temp.check('cannot skip a step (accepted → ready)',
  pg_temp.err(format($q$select public.order_transition(%L, 'ready')$q$, pg_temp.get('o1'))) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('customer cannot cancel after acceptance',
  pg_temp.err(format($q$select public.order_transition(%L, 'cancelled')$q$, pg_temp.get('o1'))) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000002');
select pg_temp.check('owner: accepted → preparing → ready',
  public.order_transition(pg_temp.get('o1')::uuid, 'preparing')->>'to' = 'preparing'
  and public.order_transition(pg_temp.get('o1')::uuid, 'ready')->>'to' = 'ready');

select pg_temp.login('00000000-0000-4000-a000-000000000012');   -- Karthik
select pg_temp.check('rider cannot pick up before acknowledging',
  pg_temp.err(format($q$select public.order_transition(%L, 'picked_up')$q$, pg_temp.get('o1'))) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.check('rider acknowledges assignment', pg_temp.val(format($q$select public.acknowledge_assignment(
  (select id from public.delivery_assignments where order_id = %L and status = 'pending_ack'))->>'ok'$q$, pg_temp.get('o1'))) = 'true');
select pg_temp.check('rider sees the order now (active + assigned)', pg_temp.val(format('select count(*) from public.orders where id = %L', pg_temp.get('o1'))) = '1');
select pg_temp.check('rider marks picked up', public.order_transition(pg_temp.get('o1')::uuid, 'picked_up')->>'to' = 'picked_up');
select pg_temp.check('rider still cannot read OTP', pg_temp.val('select count(*) from public.order_otps') = '0');

-- OTP completion (Edge Function `complete-delivery` calls this with the signed-in rider)
select pg_temp.login(null);
select pg_temp.check('wrong OTP rejected, attempts counted',
  public.complete_delivery_svc(pg_temp.get('o1')::uuid, '00000000-0000-4000-a000-000000000012', 'abcd')->>'attemptsLeft' = '4');
select pg_temp.check('another rider cannot complete it',
  pg_temp.err(format($q$select public.complete_delivery_svc(%L, '00000000-0000-4000-a000-000000000011', '1234')$q$, pg_temp.get('o1'))) = 'ORDER_NOT_FOUND');
select pg_temp.check('correct OTP delivers the order',
  (public.complete_delivery_svc(pg_temp.get('o1')::uuid, '00000000-0000-4000-a000-000000000012',
     (select delivery_otp from public.order_otps where order_id = pg_temp.get('o1')::uuid))->>'ok') = 'true'
  and pg_temp.val(format('select status from public.orders where id = %L', pg_temp.get('o1'))) = 'delivered');
select pg_temp.check('assignment marked completed',
  pg_temp.val(format($q$select status from public.delivery_assignments where order_id = %L and rider_id = '00000000-0000-4000-a000-000000000012'$q$, pg_temp.get('o1'))) = 'completed');

-- OTP lock after 5 wrong attempts (on seeded O1, picked up by Murugan)
select public.complete_delivery_svc('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', '0000')
from generate_series(1, 5);
select pg_temp.check('OTP locks after 5 wrong attempts',
  pg_temp.err($q$select public.complete_delivery_svc('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', '1111')$q$) = 'OTP_LOCKED');

-- ===================== Refunds =====================
-- Merchant rejects → full refund queued
select pg_temp.put('ch2', (public.create_checkout_svc('00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-f200-000000000002', '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]')).id::text);
update public.checkouts set razorpay_order_id = 'order_TEST_CH2' where id = pg_temp.get('ch2')::uuid;
select pg_temp.put('o2', public.finalize_checkout_svc('order_TEST_CH2', 'pay_TEST_CH2',
  (select round(grand_total * 100)::bigint from public.checkouts where id = pg_temp.get('ch2')::uuid), '{}')::text);
select pg_temp.login('00000000-0000-4000-a000-000000000003');    -- T. Nagar manager rejects
select pg_temp.check('manager rejects own-branch order → refund queued',
  public.order_transition(pg_temp.get('o2')::uuid, 'rejected', 'Out of rice')->>'refundQueued' = 'true');
select pg_temp.login(null);
select pg_temp.check('refund is full amount, status requested',
  pg_temp.val(format($q$select r.amount = p.amount and r.status = 'requested' from public.refunds r join public.payments p on p.id = r.payment_id where p.order_id = %L$q$, pg_temp.get('o2'))) = 'true');

-- Customer cancels before acceptance → refund queued
select pg_temp.put('ch3', (public.create_checkout_svc('00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-f200-000000000002', '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]')).id::text);
update public.checkouts set razorpay_order_id = 'order_TEST_CH3' where id = pg_temp.get('ch3')::uuid;
select pg_temp.put('o3', public.finalize_checkout_svc('order_TEST_CH3', 'pay_TEST_CH3',
  (select round(grand_total * 100)::bigint from public.checkouts where id = pg_temp.get('ch3')::uuid), '{}')::text);
select pg_temp.login('00000000-0000-4000-a000-000000000022');
select pg_temp.check('customer cancels before acceptance → refund queued',
  public.order_transition(pg_temp.get('o3')::uuid, 'cancelled', 'Changed my mind')->>'refundQueued' = 'true');

-- Merchant timeout → auto reject + refund (seeded O3 placed at Thendral; pretend it is 10 min old)
-- On staging the real timer rejected O3 long ago (and its refund failed: the seed payment is fake) → put it back first.
select pg_temp.login(null);
delete from public.refunds where payment_id in (select id from public.payments where order_id = '00000000-0000-4000-f300-000000000003');
update public.payments set status = 'paid' where order_id = '00000000-0000-4000-f300-000000000003';
update public.orders set status = 'placed', closed_at = null, cancel_reason = null where id = '00000000-0000-4000-f300-000000000003';
update public.orders set placed_at = now() - interval '10 minutes' where id = '00000000-0000-4000-f300-000000000003';
select pg_temp.put('timers', public.run_order_timers_svc()::text);
select pg_temp.check('timer: unaccepted order auto-rejected after 3 min',
  pg_temp.val($q$select status || '/' || cancel_reason from public.orders where id = '00000000-0000-4000-f300-000000000003'$q$) = 'rejected/merchant_timeout');
select pg_temp.check('timer: timeout refund queued',
  pg_temp.val($q$select count(*) from public.refunds r join public.payments p on p.id = r.payment_id
                where p.order_id = '00000000-0000-4000-f300-000000000003' and r.status = 'requested'$q$) = '1');
select pg_temp.check('timer: reports refunds waiting for the worker', (pg_temp.get('timers')::jsonb->>'refundsWaiting')::int >= 3, pg_temp.get('timers'));
select pg_temp.check('refund worker bookkeeping: processed marks payment refunded',
  pg_temp.err($q$select public.mark_refund_svc((select r.id from public.refunds r join public.payments p on p.id = r.payment_id
     where p.order_id = '00000000-0000-4000-f300-000000000003'), 'processed', 'rfnd_TEST')$q$) is null
  and pg_temp.val($q$select status from public.payments where order_id = '00000000-0000-4000-f300-000000000003'$q$) = 'refunded');

-- ===================== Assignment expiry + manual assignment =====================
select pg_temp.put('ch4', (public.create_checkout_svc('00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002',
  '00000000-0000-4000-f200-000000000002', '[{"itemId":"00000000-0000-4000-d200-000000000005","qty":1}]')).id::text);
update public.checkouts set razorpay_order_id = 'order_TEST_CH4' where id = pg_temp.get('ch4')::uuid;
select pg_temp.put('o4', public.finalize_checkout_svc('order_TEST_CH4', 'pay_TEST_CH4',
  (select round(grand_total * 100)::bigint from public.checkouts where id = pg_temp.get('ch4')::uuid), '{}')::text);
-- T. Nagar riders: Murugan (busy on seeded O1), Selvam (draft) → nobody free
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select pg_temp.check('accept with no free rider → needsManualAssign (merchant alerted)',
  public.order_transition(pg_temp.get('o4')::uuid, 'accepted')->>'needsManualAssign' = 'true');
select pg_temp.check('manual assign: rider of another brand refused',
  pg_temp.err(format($q$select public.assign_rider_manually(%L, '00000000-0000-4000-a000-000000000014')$q$, pg_temp.get('o4'))) = 'RIDER_NOT_AVAILABLE');
select pg_temp.check('manual assign: draft rider refused',
  pg_temp.err(format($q$select public.assign_rider_manually(%L, '00000000-0000-4000-a000-000000000013')$q$, pg_temp.get('o4'))) = 'RIDER_NOT_AVAILABLE');
select pg_temp.check('manual assign: rider on another delivery refused (one order per rider)',
  pg_temp.err(format($q$select public.assign_rider_manually(%L, '00000000-0000-4000-a000-000000000011')$q$, pg_temp.get('o4'))) = 'RIDER_BUSY');
-- Murugan's order O1 is out for delivery with a locked OTP: the admin cancels it (customer unreachable)
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('admin can cancel after pickup (picked_up → cancelled)',
  public.admin_cancel_order('00000000-0000-4000-f300-000000000001', false, 'Customer unreachable')->>'to' = 'cancelled');
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select pg_temp.check('manual assign: mapped active rider accepted (Murugan, now free)',
  pg_temp.val(format($q$select public.assign_rider_manually(%L, '00000000-0000-4000-a000-000000000011')->>'ok'$q$, pg_temp.get('o4'))) = 'true');
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select pg_temp.check('other brand owner cannot assign',
  pg_temp.err(format($q$select public.assign_rider_manually(%L, '00000000-0000-4000-a000-000000000011')$q$, pg_temp.get('o4'))) = 'FORBIDDEN');

-- Expiry: Murugan ignores it for 60 s → expired; no other free T. Nagar rider → order unassigned, reported
select pg_temp.login(null);
update public.delivery_assignments set ack_deadline = now() - interval '1 second'
 where order_id = pg_temp.get('o4')::uuid and status = 'pending_ack';
select pg_temp.put('timers2', public.run_order_timers_svc()::text);
select pg_temp.check('expiry: unacknowledged assignment expires',
  pg_temp.val(format($q$select status from public.delivery_assignments where order_id = %L and rider_id = '00000000-0000-4000-a000-000000000011'$q$, pg_temp.get('o4'))) = 'expired');
select pg_temp.check('expiry: the rider who missed it is set offline',
  pg_temp.val($q$select is_online::text from public.riders where id = '00000000-0000-4000-a000-000000000011'$q$) = 'false');
select pg_temp.check('expiry: no next rider → order reported as unassigned',
  (pg_temp.get('timers2')::jsonb->'unassigned') ? pg_temp.get('o4'), pg_temp.get('timers2'));
select pg_temp.login('00000000-0000-4000-a000-000000000011');
select pg_temp.check('expired rider cannot acknowledge late',
  pg_temp.err(format($q$select public.acknowledge_assignment((select id from public.delivery_assignments where order_id = %L and status = 'expired'))$q$, pg_temp.get('o4'))) = 'ASSIGNMENT_EXPIRED');

-- ===================== Rider online switch =====================
select pg_temp.login('00000000-0000-4000-a000-000000000013');   -- Selvam, draft
select pg_temp.check('draft rider cannot go online', pg_temp.err('select public.set_rider_online(true)') = 'RIDER_NOT_ACTIVE');
select pg_temp.login('00000000-0000-4000-a000-000000000012');   -- Karthik, active
select pg_temp.check('active rider can go offline', public.set_rider_online(false) = false);
select pg_temp.login('00000000-0000-4000-a000-000000000021');   -- customer
select pg_temp.check('customer cannot use rider switch', pg_temp.err('select public.set_rider_online(true)') = 'RIDER_NOT_ACTIVE');

select n, name, ok, got from _r order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from _r;

rollback;
