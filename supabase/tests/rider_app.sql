-- =====================================================================
-- Rider-app tests (staging, needs supabase/seed.sql).
-- Heartbeat + stale riders, auto-offline on a missed order, one order per rider,
-- rider RPCs, what a rider sees before/after acknowledging, push queue,
-- OTP attempts reset, admin cancel after pickup, private order channel.
-- Runs in one transaction, rolled back.
--   psql "$STAGING_DB_URL" -f supabase/tests/rider_app.sql   → every row ok = t
-- =====================================================================
begin;

create temp table _r (n serial, name text, ok boolean, got text) on commit drop;
grant all on _r to authenticated, anon;
grant usage on sequence _r_n_seq to authenticated, anon;

create function pg_temp.login(uid uuid) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
    case when uid is null then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end, true);
  if uid is not null then execute 'set local role authenticated'; end if;
end $f$;
create function pg_temp.check(name text, ok boolean, got text default null) returns void language sql as
  $f$ insert into _r (name, ok, got) values (name, coalesce(ok, false), got) $f$;
create function pg_temp.err(q text) returns text language plpgsql as
  $f$ begin execute q; return null; exception when others then return sqlerrm; end $f$;
create function pg_temp.val(q text) returns text language plpgsql as
  $f$ declare r text; begin execute q into r; return r; end $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- Seed: Murugan (…11, Anna Nagar + T. Nagar, on O1 picked_up) · Karthik (…12, Anna Nagar) · Selvam (…13, draft)
--       Ravi (…14, Thendral Velachery) · O3 placed at Thendral by Arun (…22)
-- Start from a known state: nobody has sent a heartbeat yet, and O3 is freshly placed
-- (on staging the accept timer rejected it long ago).
select pg_temp.login(null);
update public.riders set last_seen_at = null;
update public.orders set status = 'placed', rider_id = null, placed_at = now(), closed_at = null, cancel_reason = null
 where id = '00000000-0000-4000-f300-000000000003';

-- ===================== Push tokens =====================
select pg_temp.login('00000000-0000-4000-a000-000000000012');   -- Karthik
select pg_temp.check('push token: rider registers this device',
  pg_temp.err($q$select public.register_push_token('ExponentPushToken[test-shared-phone]')$q$) is null
  and pg_temp.val('select count(*) from public.device_tokens') = '1');
select pg_temp.check('push token: rubbish is refused',
  pg_temp.err($q$select public.register_push_token('x')$q$) = 'INVALID_INPUT');
select pg_temp.login('00000000-0000-4000-a000-000000000014');   -- Ravi logs in on the same phone
select pg_temp.check('push token: a phone belongs to one account only',
  pg_temp.err($q$select public.register_push_token('ExponentPushToken[test-shared-phone]')$q$) is null);
select pg_temp.login(null);
select pg_temp.check('push token: moved from Karthik to Ravi',
  pg_temp.val($q$select string_agg(user_id::text, ',') from public.device_tokens where token = 'ExponentPushToken[test-shared-phone]'$q$)
    = '00000000-0000-4000-a000-000000000014');
insert into public.device_tokens (user_id, token, platform)
values ('00000000-0000-4000-a000-000000000012', 'ExponentPushToken[test-karthik]', 'android');

-- ===================== Heartbeat: stale riders are skipped =====================
select pg_temp.login('00000000-0000-4000-a000-000000000004');   -- Thendral owner
select pg_temp.check('round-robin: online rider without a heartbeat is skipped → manual assign',
  public.order_transition('00000000-0000-4000-f300-000000000003', 'accepted')->>'needsManualAssign' = 'true');
select pg_temp.login(null);
update public.riders set last_seen_at = now() - interval '4 minutes' where id = '00000000-0000-4000-a000-000000000014';
select pg_temp.check('round-robin: heartbeat older than 3 minutes is skipped',
  public.assign_next_rider('00000000-0000-4000-f300-000000000003') is null);

select pg_temp.login('00000000-0000-4000-a000-000000000014');   -- Ravi's app sends a heartbeat
select pg_temp.check('heartbeat: online rider is reported online', public.rider_heartbeat()->>'online' = 'true');
select pg_temp.check('heartbeat: updates last_seen_at',
  pg_temp.val($q$select last_seen_at > now() - interval '5 seconds' from public.riders where id = '00000000-0000-4000-a000-000000000014'$q$) = 'true');
select pg_temp.login('00000000-0000-4000-a000-000000000022');   -- customer
select pg_temp.check('heartbeat: not for customers', pg_temp.err('select public.rider_heartbeat()') = 'RIDER_NOT_ACTIVE');
select pg_temp.login('00000000-0000-4000-a000-000000000013');   -- Selvam (draft)
select pg_temp.check('heartbeat: draft rider is reported offline, last_seen_at untouched',
  public.rider_heartbeat()->>'online' = 'false'
  and pg_temp.val($q$select (last_seen_at is null)::text from public.riders where id = '00000000-0000-4000-a000-000000000013'$q$) = 'true');

select pg_temp.login(null);
select pg_temp.check('round-robin: rider with a fresh heartbeat gets the order',
  public.assign_next_rider('00000000-0000-4000-f300-000000000003') = '00000000-0000-4000-a000-000000000014');
select pg_temp.check('push: new assignment is queued for the rider''s phone',
  pg_temp.val($q$select count(*) from net.http_request_queue
                where url like '%/functions/v1/push-send' and convert_from(body, 'utf8')::jsonb->>'kind' = 'assignment'
                  and convert_from(body, 'utf8')::jsonb->>'userId' = '00000000-0000-4000-a000-000000000014'$q$) = '1');

-- ===================== Before acknowledging: no customer details =====================
select pg_temp.login('00000000-0000-4000-a000-000000000014');
select pg_temp.check('job (pending): assignment waiting for acknowledgement',
  public.rider_current_job()->>'assignmentStatus' = 'pending_ack', public.rider_current_job()::text);
select pg_temp.check('job (pending): branch with plain lat/lng',
  (public.rider_current_job()->'outlet'->>'lat')::numeric between 12 and 14
  and public.rider_current_job()->'outlet'->>'name' = 'Thendral — Velachery');
select pg_temp.check('job (pending): drop area and distance only',
  public.rider_current_job()->'drop'->>'area' = 'Chennai 600017'
  and (public.rider_current_job()->'drop'->>'distanceM')::int > 0);
select pg_temp.check('job (pending): customer details hidden', public.rider_current_job()->'customer' = 'null'::jsonb);
select pg_temp.check('RLS (pending): rider cannot read the order row yet',
  pg_temp.val($q$select count(*) from public.orders where id = '00000000-0000-4000-f300-000000000003'$q$) = '0');
select pg_temp.check('channel (pending): rider cannot join or send',
  not public.can_view_order('00000000-0000-4000-f300-000000000003')
  and not public.can_broadcast_order('00000000-0000-4000-f300-000000000003'));

-- ===================== After acknowledging =====================
select pg_temp.check('rider acknowledges',
  public.acknowledge_assignment((public.rider_current_job()->>'assignmentId')::uuid)->>'ok' = 'true');
select pg_temp.check('job (acknowledged): customer name, phone, address and drop point',
  public.rider_current_job()->'customer'->>'name' = 'Arun'
  and public.rider_current_job()->'customer'->>'phone' = '919000000022'
  and public.rider_current_job()->'customer'->>'line1' like '7, Thyagaraya%'
  and (public.rider_current_job()->'customer'->>'lng')::numeric between 80 and 81, public.rider_current_job()->>'customer');
select pg_temp.check('job (acknowledged): items listed', jsonb_array_length(public.rider_current_job()->'order'->'items') >= 1);
select pg_temp.check('RLS (acknowledged): rider can read the order row',
  pg_temp.val($q$select count(*) from public.orders where id = '00000000-0000-4000-f300-000000000003'$q$) = '1');
select pg_temp.check('rider still cannot read the OTP', pg_temp.val('select count(*) from public.order_otps') = '0');
select pg_temp.check('channel: assigned rider can join and send location',
  public.can_view_order(public.order_id_from_topic('order:00000000-0000-4000-f300-000000000003'))
  and public.can_broadcast_order('00000000-0000-4000-f300-000000000003'));

select pg_temp.login('00000000-0000-4000-a000-000000000022');   -- Arun, the order's customer
select pg_temp.check('channel: the customer can join but not send',
  public.can_view_order('00000000-0000-4000-f300-000000000003') and not public.can_broadcast_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000021');   -- Priya, another customer
select pg_temp.check('channel: another customer cannot join', not public.can_view_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000011');   -- Murugan, another brand's rider
select pg_temp.check('channel: another rider cannot join or send',
  not public.can_view_order('00000000-0000-4000-f300-000000000003') and not public.can_broadcast_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- Amudham owner
select pg_temp.check('channel: another restaurant''s staff cannot join', not public.can_view_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000004');   -- Thendral owner
select pg_temp.check('channel: the outlet''s staff can join but not send',
  public.can_view_order('00000000-0000-4000-f300-000000000003') and not public.can_broadcast_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000001');   -- admin
select pg_temp.check('channel: admin can join', public.can_view_order('00000000-0000-4000-f300-000000000003'));
select pg_temp.check('channel: other topics map to no order',
  public.order_id_from_topic('order:not-a-uuid') is null and public.order_id_from_topic('room:1') is null
  and not coalesce(public.can_view_order(public.order_id_from_topic('room:1')), false));

-- ===================== One active order per rider =====================
select pg_temp.login(null);
insert into public.orders (id, customer_id, outlet_id, status, delivery_location, address_snapshot, customer_phone, item_total, grand_total)
values ('00000000-0000-4000-f300-000000000099', '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000003',
        'accepted', 'SRID=4326;POINT(80.237 13.04)', '{}', '919000000022', 100, 100);
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select pg_temp.check('manual assign: busy rider refused with RIDER_BUSY',
  pg_temp.err($q$select public.assign_rider_manually('00000000-0000-4000-f300-000000000099', '00000000-0000-4000-a000-000000000014')$q$) = 'RIDER_BUSY');
select pg_temp.check('manual assign: re-sending the same order to its own rider is still allowed',
  pg_temp.err($q$select public.assign_rider_manually('00000000-0000-4000-f300-000000000003', '00000000-0000-4000-a000-000000000014')$q$) is null);

-- ===================== Missed assignment → rider set offline =====================
select pg_temp.login(null);
update public.riders set last_seen_at = now() where id = '00000000-0000-4000-a000-000000000012';
insert into public.orders (id, customer_id, outlet_id, status, delivery_location, address_snapshot, customer_phone, item_total, grand_total)
values ('00000000-0000-4000-f300-000000000098', '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001',
        'accepted', 'SRID=4326;POINT(80.2015 13.0905)', '{"city":"Chennai","pincode":"600040"}', '919000000021', 100, 100);
select pg_temp.check('round-robin: Karthik (free, fresh heartbeat) gets the Anna Nagar order',
  public.assign_next_rider('00000000-0000-4000-f300-000000000098') = '00000000-0000-4000-a000-000000000012');
update public.delivery_assignments set ack_deadline = now() - interval '1 second'
 where order_id = '00000000-0000-4000-f300-000000000098' and status = 'pending_ack';
select pg_temp.check('expiry: nobody else is free → order reported for manual assignment',
  pg_temp.val('select string_agg(x::text, '','') from public.expire_stale_assignments() x') like '%00000000-0000-4000-f300-000000000098%');
select pg_temp.check('expiry: the rider who missed it is set offline',
  pg_temp.val($q$select is_online::text from public.riders where id = '00000000-0000-4000-a000-000000000012'$q$) = 'false');
select pg_temp.check('expiry: "you were set offline" push is queued',
  pg_temp.val($q$select count(*) from net.http_request_queue
                where convert_from(body, 'utf8')::jsonb->>'kind' = 'missed_offline'
                  and convert_from(body, 'utf8')::jsonb->>'userId' = '00000000-0000-4000-a000-000000000012'$q$) = '1');
select pg_temp.login('00000000-0000-4000-a000-000000000012');
select pg_temp.check('expiry: the app learns it from the next heartbeat', public.rider_heartbeat()->>'online' = 'false');
select pg_temp.check('expiry: the missed job is no longer shown', public.rider_current_job() is null);
select pg_temp.check('expiry: one tap brings the rider back online',
  public.set_rider_online(true) and public.rider_heartbeat()->>'online' = 'true');

-- ===================== Rider home =====================
select pg_temp.login('00000000-0000-4000-a000-000000000011');   -- Murugan
select pg_temp.check('home: rider, brand and 2 mapped branches',
  public.rider_home()->>'name' = 'Murugan' and public.rider_home()->>'brandName' is not null
  and jsonb_array_length(public.rider_home()->'outlets') = 2 and (public.rider_home()->>'deliveredToday')::int >= 0,
  public.rider_home()::text);
select pg_temp.check('home: seeded job (O1, picked up) is the current job with customer details',
  public.rider_current_job()->'order'->>'status' = 'picked_up' and public.rider_current_job()->'customer'->>'phone' = '919000000021');
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('home: nothing for a customer', public.rider_home() is null and public.rider_current_job() is null);

-- ===================== OTP locked → staff reset =====================
select pg_temp.login(null);
select public.complete_delivery_svc('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', '0000')
from generate_series(1, 5);
select pg_temp.check('OTP is locked after 5 wrong codes',
  pg_temp.err($q$select public.complete_delivery_svc('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', '1111')$q$) = 'OTP_LOCKED');
select pg_temp.login('00000000-0000-4000-a000-000000000011');
select pg_temp.check('OTP reset: the rider cannot reset it',
  pg_temp.err($q$select public.reset_delivery_otp_attempts('00000000-0000-4000-f300-000000000001')$q$) = 'FORBIDDEN');
select pg_temp.login('00000000-0000-4000-a000-000000000003');   -- T. Nagar manager (O1 is Anna Nagar)
select pg_temp.check('OTP reset: another branch''s manager cannot reset it',
  pg_temp.err($q$select public.reset_delivery_otp_attempts('00000000-0000-4000-f300-000000000001')$q$) = 'FORBIDDEN');
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select pg_temp.check('OTP reset: only for orders out for delivery',
  pg_temp.err($q$select public.reset_delivery_otp_attempts('00000000-0000-4000-f300-000000000003')$q$) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- Amudham owner
select pg_temp.check('OTP reset: the restaurant can reset its own order',
  public.reset_delivery_otp_attempts('00000000-0000-4000-f300-000000000001')->>'ok' = 'true');
select pg_temp.check('OTP reset: recorded on the order timeline',
  pg_temp.val($q$select count(*) from public.order_status_events where order_id = '00000000-0000-4000-f300-000000000001'
                and note = 'otp attempts reset' and actor_id = '00000000-0000-4000-a000-000000000002'
                and from_status = 'picked_up' and to_status = 'picked_up'$q$) = '1');
select pg_temp.login(null);
select pg_temp.check('OTP reset: the rider can try again (5 attempts)',
  public.complete_delivery_svc('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', 'zzzz')->>'attemptsLeft' = '4');

-- ===================== Admin cancel after pickup =====================
select pg_temp.login('00000000-0000-4000-a000-000000000002');
select pg_temp.check('cancel after pickup: not for the restaurant',
  pg_temp.err($q$select public.order_transition('00000000-0000-4000-f300-000000000001', 'cancelled', 'x')$q$) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('cancel after pickup: not for the customer',
  pg_temp.err($q$select public.order_transition('00000000-0000-4000-f300-000000000001', 'cancelled', 'x')$q$) = 'TRANSITION_NOT_ALLOWED');
select pg_temp.login('00000000-0000-4000-a000-000000000001');   -- admin
select pg_temp.check('cancel after pickup: admin cancels, no automatic refund',
  (select r->>'to' = 'cancelled' and r->>'from' = 'picked_up' and r->>'refundQueued' = 'false'
   from public.admin_cancel_order('00000000-0000-4000-f300-000000000001', false, 'Customer unreachable') r));
select pg_temp.check('cancel after pickup: status event written',
  pg_temp.val($q$select count(*) from public.order_status_events where order_id = '00000000-0000-4000-f300-000000000001'
                and from_status = 'picked_up' and to_status = 'cancelled'$q$) = '1');
select pg_temp.login('00000000-0000-4000-a000-000000000011');
select pg_temp.check('cancel after pickup: the rider is released and loses the customer''s details',
  public.rider_current_job() is null and pg_temp.val('select count(*) from public.orders') = '0');

select n, name, ok, got from _r order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from _r;

rollback;
