-- =====================================================================
-- Stage 5 — rider app
--   round-robin: heartbeat (skip stale riders) + auto-offline on a missed order
--   one active order per rider (RIDER_BUSY on manual assign)
--   push notifications (pg_net → Edge Function `push-send`)
--   OTP attempts reset · admin cancel after pickup
--   rider RPCs (home, current job, heartbeat, push token)
--   riders see an order only after acknowledging it
--   private Realtime channel order:{order_id}
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Push: queue a notification for one user. The Edge Function looks up
--    the user's device tokens and calls the Expo push service.
--    pg_net sends after commit, so a rolled-back assignment never notifies.
--    Push must never block an assignment: every failure is swallowed.
-- ---------------------------------------------------------------------
create or replace function public.notify_push_svc(p_user uuid, p_kind text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_secret text;
begin
  if not exists (select 1 from public.device_tokens where user_id = p_user) then return; end if;
  select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
  if v_url is null or v_secret is null then return; end if;
  perform net.http_post(
    url     := v_url || '/functions/v1/push-send',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
    body    := jsonb_build_object('userId', p_user, 'kind', p_kind, 'data', coalesce(p_data, '{}'::jsonb)),
    timeout_milliseconds := 10000);
exception when others then
  raise warning 'push not queued (%): %', p_kind, sqlerrm;
end $$;

-- Every new assignment (round-robin or manual) alerts the rider.
create or replace function public.push_new_assignment()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare v_order_no bigint; v_outlet text;
begin
  select o.order_no, ot.name into v_order_no, v_outlet
  from public.orders o join public.outlets ot on ot.id = o.outlet_id where o.id = new.order_id;
  perform public.notify_push_svc(new.rider_id, 'assignment', jsonb_build_object(
    'assignmentId', new.id, 'orderId', new.order_id, 'orderNo', v_order_no, 'outletName', v_outlet,
    'ackDeadline', new.ack_deadline));
  return null;
end $$;

create trigger delivery_assignments_push
  after insert on public.delivery_assignments
  for each row when (new.status = 'pending_ack')
  execute function public.push_new_assignment();

-- ---------------------------------------------------------------------
-- 2. Round-robin: skip riders whose app has not sent a heartbeat for 3 minutes.
-- ---------------------------------------------------------------------
create or replace function public.assign_next_rider(p_order_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_outlet_id  uuid;
  v_last       uuid;
  v_rider_id   uuid;
  v_timeout_s  integer;
begin
  select o.outlet_id, ot.rr_last_rider_id
    into v_outlet_id, v_last
  from public.orders o
  join public.outlets ot on ot.id = o.outlet_id
  where o.id = p_order_id
  for update of ot;              -- serialise assignments per outlet

  if v_outlet_id is null then
    raise exception 'Order % not found', p_order_id;
  end if;

  select coalesce((value ->> 'ack_timeout_s')::int, 60)
    into v_timeout_s
  from public.platform_settings where key = 'assignment';
  v_timeout_s := coalesce(v_timeout_s, 60);

  select r.id into v_rider_id
  from public.riders r
  join public.rider_outlets ro on ro.rider_id = r.id
  where ro.outlet_id = v_outlet_id
    and r.status = 'active'
    and r.is_online
    -- the rider app sends a heartbeat every 60 s while online
    and r.last_seen_at > now() - interval '3 minutes'
    -- not busy with another active order
    and not exists (
      select 1 from public.orders o2
      where o2.rider_id = r.id
        and o2.id <> p_order_id
        and o2.status in ('accepted', 'preparing', 'ready', 'picked_up')
    )
    -- not already timed out on this order
    and not exists (
      select 1 from public.delivery_assignments da
      where da.order_id = p_order_id and da.rider_id = r.id and da.status = 'expired'
    )
  -- riders after the pointer first, then wrap around
  order by (r.id <= coalesce(v_last, '00000000-0000-0000-0000-000000000000'::uuid)), r.id
  limit 1;

  if v_rider_id is null then
    update public.orders set rider_id = null where id = p_order_id;
    return null;
  end if;

  -- close any open assignment for this order
  update public.delivery_assignments
     set status = 'reassigned'
   where order_id = p_order_id and status in ('pending_ack', 'acknowledged');

  insert into public.delivery_assignments (order_id, rider_id, ack_deadline)
  values (p_order_id, v_rider_id, now() + make_interval(secs => v_timeout_s));

  update public.orders  set rider_id = v_rider_id where id = p_order_id;
  update public.outlets set rr_last_rider_id = v_rider_id where id = v_outlet_id;

  return v_rider_id;
end;
$$;

-- A rider who misses an assignment is set offline and told why; one tap brings them back online.
create or replace function public.expire_stale_assignments()
returns setof uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_assignment record;
begin
  for v_assignment in
    select id, order_id, rider_id from public.delivery_assignments
    where status = 'pending_ack' and ack_deadline < now()
    for update skip locked
  loop
    update public.delivery_assignments set status = 'expired' where id = v_assignment.id;
    update public.riders set is_online = false where id = v_assignment.rider_id and is_online;
    perform public.notify_push_svc(v_assignment.rider_id, 'missed_offline',
                                   jsonb_build_object('orderId', v_assignment.order_id));
    if public.assign_next_rider(v_assignment.order_id) is null then
      return next v_assignment.order_id;
    end if;
  end loop;
  return;
end;
$$;

-- Heartbeat: the rider app calls this every 60 s while online and idle
-- (update_rider_location does the same job while on an order).
-- Returns the rider's real state so the app notices when it was set offline.
create or replace function public.rider_heartbeat()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v record;
begin
  update public.riders r set last_seen_at = now()
  from public.profiles p
  where r.id = (select auth.uid()) and p.id = r.id and p.is_active and r.status = 'active' and r.is_online;

  select r.status, r.is_online, p.is_active into v
  from public.riders r join public.profiles p on p.id = r.id
  where r.id = (select auth.uid());
  if not found then perform public.app_error('RIDER_NOT_ACTIVE'); end if;
  return jsonb_build_object('online', v.is_online and v.is_active and v.status = 'active',
                            'status', v.status, 'serverTime', now());
end $$;

-- ---------------------------------------------------------------------
-- 3. Manual assignment: one active order per rider (no batching in Phase 1).
-- ---------------------------------------------------------------------
create or replace function public.assign_rider_manually(p_order uuid, p_rider uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_o public.orders; v_timeout int;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then perform public.app_error('ORDER_NOT_FOUND'); end if;
  if not (public.actor_manages_outlet((select auth.uid()), v_o.outlet_id) or public.actor_is_admin((select auth.uid()))) then
    perform public.app_error('FORBIDDEN');
  end if;
  if v_o.status not in ('accepted', 'preparing', 'ready') then
    perform public.app_error('TRANSITION_NOT_ALLOWED', 'cannot assign in status ' || v_o.status);
  end if;
  if not exists (select 1 from public.riders r join public.rider_outlets ro on ro.rider_id = r.id
                 where r.id = p_rider and ro.outlet_id = v_o.outlet_id and r.status = 'active') then
    perform public.app_error('RIDER_NOT_AVAILABLE');
  end if;
  if exists (select 1 from public.orders o2
             where o2.rider_id = p_rider and o2.id <> p_order
               and o2.status in ('accepted', 'preparing', 'ready', 'picked_up')) then
    perform public.app_error('RIDER_BUSY');
  end if;

  select coalesce((value->>'ack_timeout_s')::int, 60) into v_timeout from public.platform_settings where key = 'assignment';
  update public.delivery_assignments set status = 'reassigned'
   where order_id = p_order and status in ('pending_ack', 'acknowledged');
  insert into public.delivery_assignments (order_id, rider_id, assigned_by, ack_deadline)
  values (p_order, p_rider, (select auth.uid()), now() + make_interval(secs => coalesce(v_timeout, 60)));
  update public.orders set rider_id = p_rider where id = p_order;
  return jsonb_build_object('ok', true, 'orderId', p_order, 'riderId', p_rider);
end $$;

-- ---------------------------------------------------------------------
-- 4. Delivery OTP: branch staff or admin can clear the wrong-attempt counter
--    (the rider then calls the customer and tries again). Logged on the order.
-- ---------------------------------------------------------------------
create or replace function public.reset_delivery_otp_attempts(p_order uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_o public.orders;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then perform public.app_error('ORDER_NOT_FOUND'); end if;
  if not (public.actor_manages_outlet((select auth.uid()), v_o.outlet_id) or public.actor_is_admin((select auth.uid()))) then
    perform public.app_error('FORBIDDEN');
  end if;
  if v_o.status <> 'picked_up' then
    perform public.app_error('TRANSITION_NOT_ALLOWED', 'order is ' || v_o.status);
  end if;
  update public.order_otps set failed_attempts = 0 where order_id = p_order;
  insert into public.order_status_events (order_id, from_status, to_status, actor_id, note)
  values (p_order, v_o.status, v_o.status, (select auth.uid()), 'otp attempts reset');
  return jsonb_build_object('ok', true, 'orderId', p_order);
end $$;

-- ---------------------------------------------------------------------
-- 5. State machine: admin may also cancel after pickup (customer unreachable).
--    Only the last CASE branch changed.
-- ---------------------------------------------------------------------
create or replace function public.transition_order_svc(
  p_order uuid, p_to public.order_status, p_actor uuid, p_note text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_o        public.orders;
  v_from     public.order_status;
  v_is_admin boolean := p_actor is not null and public.actor_is_admin(p_actor);
  v_is_staff boolean;
  v_ok       boolean := false;
  v_rider    uuid;
  v_refund   boolean := false;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found then perform public.app_error('ORDER_NOT_FOUND'); end if;
  v_from := v_o.status;
  v_is_staff := p_actor is not null and public.actor_manages_outlet(p_actor, v_o.outlet_id);

  v_ok := coalesce(case
    when v_from = 'placed'    and p_to = 'accepted'  then v_is_staff or v_is_admin
    when v_from = 'placed'    and p_to = 'rejected'  then v_is_staff or v_is_admin or p_actor is null
    when v_from = 'placed'    and p_to = 'cancelled' then p_actor = v_o.customer_id or v_is_admin
    when v_from = 'accepted'  and p_to = 'preparing' then v_is_staff or v_is_admin
    when v_from = 'preparing' and p_to = 'ready'     then v_is_staff or v_is_admin
    when v_from = 'ready'     and p_to = 'picked_up' then v_is_admin or (
           p_actor = v_o.rider_id and exists (
             select 1 from public.delivery_assignments
             where order_id = p_order and rider_id = p_actor and status = 'acknowledged'))
    when v_from in ('accepted', 'preparing', 'ready', 'picked_up') and p_to = 'cancelled' then v_is_admin
    else false
  end, false);
  if not v_ok then
    perform public.app_error('TRANSITION_NOT_ALLOWED', format('%s → %s', v_from, p_to));
  end if;

  update public.orders set
    status       = p_to,
    accepted_at  = case when p_to = 'accepted'  then now() else accepted_at end,
    ready_at     = case when p_to = 'ready'     then now() else ready_at end,
    picked_up_at = case when p_to = 'picked_up' then now() else picked_up_at end,
    closed_at    = case when p_to in ('rejected', 'cancelled') then now() else closed_at end,
    cancel_reason = case when p_to in ('rejected', 'cancelled') then coalesce(p_note, cancel_reason) else cancel_reason end
  where id = p_order;

  insert into public.order_status_events (order_id, from_status, to_status, actor_id, note)
  values (p_order, v_from, p_to, p_actor, p_note);

  if p_to = 'accepted' then
    v_rider := public.assign_next_rider(p_order);             -- NULL → merchant must assign manually
  elsif p_to in ('rejected', 'cancelled') then
    update public.delivery_assignments set status = 'reassigned'
     where order_id = p_order and status in ('pending_ack', 'acknowledged');
    if v_from = 'placed' then                                 -- automatic full refund before acceptance
      insert into public.refunds (payment_id, amount, status, reason, created_by)
      select p.id, p.amount, 'requested', coalesce(p_note, p_to::text), p_actor
      from public.payments p
      where p.order_id = p_order and p.status = 'paid'
        and not exists (select 1 from public.refunds r where r.payment_id = p.id);
      v_refund := found;
    end if;
  end if;

  return jsonb_build_object('orderId', p_order, 'from', v_from, 'to', p_to,
                            'riderId', coalesce(v_rider, v_o.rider_id),
                            'needsManualAssign', p_to = 'accepted' and v_rider is null,
                            'refundQueued', v_refund);
end $$;

-- ---------------------------------------------------------------------
-- 6. Riders see an order (customer phone, address) only after they have
--    acknowledged it, and only while it is active.
-- ---------------------------------------------------------------------
create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and (
        o.customer_id = auth.uid()
        or (o.rider_id = auth.uid() and o.status in ('accepted', 'preparing', 'ready', 'picked_up')
            and exists (select 1 from public.delivery_assignments da
                        where da.order_id = o.id and da.rider_id = o.rider_id and da.status = 'acknowledged'))
        or o.outlet_id in (select public.staff_outlet_ids())
        or public.is_admin()
      )
  );
$$;

-- ---------------------------------------------------------------------
-- 7. Rider app RPCs
-- ---------------------------------------------------------------------
-- Home screen: the rider, mapped branches, today's deliveries (IST). NULL when the caller is not a rider.
create or replace function public.rider_home()
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'riderId', r.id, 'name', r.full_name, 'status', r.status, 'isActive', p.is_active, 'isOnline', r.is_online,
    'vehicleNumber', r.vehicle_number, 'brandName', b.name,
    'outlets', (select coalesce(jsonb_agg(jsonb_build_object('id', ot.id, 'name', ot.name, 'phone', ot.phone) order by ot.name), '[]'::jsonb)
                from public.rider_outlets ro join public.outlets ot on ot.id = ro.outlet_id where ro.rider_id = r.id),
    'deliveredToday', (select count(*) from public.orders o
                       where o.rider_id = r.id and o.status = 'delivered'
                         and (o.delivered_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'serverTime', now())
  from public.riders r
  join public.profiles p on p.id = r.id
  join public.brands b on b.id = r.brand_id
  where r.id = (select auth.uid());
$$;

-- The rider's open assignment, or NULL. Before acknowledging: branch, items, drop area and distance.
-- After acknowledging: also the customer's name, phone, full address and drop point.
create or replace function public.rider_current_job()
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select jsonb_build_object(
    'assignmentId', da.id, 'assignmentStatus', da.status, 'assignedAt', da.assigned_at, 'ackDeadline', da.ack_deadline,
    'serverTime', now(),
    'order', jsonb_build_object(
      'id', o.id, 'orderNo', o.order_no, 'status', o.status,
      'items', (select coalesce(jsonb_agg(jsonb_build_object('name', i.name, 'variantName', i.variant_name, 'qty', i.quantity) order by i.name), '[]'::jsonb)
                from public.order_items i where i.order_id = o.id)),
    'outlet', jsonb_build_object('name', ot.name, 'address', ot.address, 'phone', ot.phone,
                                 'lat', st_y(ot.location::geometry), 'lng', st_x(ot.location::geometry)),
    'drop', jsonb_build_object('area', concat_ws(' ', o.address_snapshot->>'city', o.address_snapshot->>'pincode'),
                               'distanceM', round(st_distance(ot.location, o.delivery_location))::int),
    'customer', case when da.status = 'acknowledged' then jsonb_build_object(
      'name', c.full_name, 'phone', o.customer_phone,
      'line1', o.address_snapshot->>'line1', 'line2', o.address_snapshot->>'line2',
      'landmark', o.address_snapshot->>'landmark', 'city', o.address_snapshot->>'city', 'pincode', o.address_snapshot->>'pincode',
      'lat', st_y(o.delivery_location::geometry), 'lng', st_x(o.delivery_location::geometry)) end)
  from public.delivery_assignments da
  join public.orders o on o.id = da.order_id and o.rider_id = da.rider_id
  join public.outlets ot on ot.id = o.outlet_id
  join public.profiles c on c.id = o.customer_id
  where da.rider_id = (select auth.uid())
    and o.status in ('accepted', 'preparing', 'ready', 'picked_up')
    and (da.status = 'acknowledged' or (da.status = 'pending_ack' and da.ack_deadline > now()))
  order by da.assigned_at desc
  limit 1;
$$;

-- Push token for this device. A token belongs to one account only (shared or resold phones).
create or replace function public.register_push_token(p_token text, p_platform text default 'android')
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if (select auth.uid()) is null then perform public.app_error('UNAUTHORIZED'); end if;
  if p_token is null or char_length(p_token) not between 10 and 300 or p_platform not in ('android', 'ios', 'web') then
    perform public.app_error('INVALID_INPUT', 'push token');
  end if;
  delete from public.device_tokens where token = p_token and user_id <> (select auth.uid());
  insert into public.device_tokens (user_id, token, platform) values ((select auth.uid()), p_token, p_platform)
  on conflict (user_id, token) do update set updated_at = now(), platform = excluded.platform;
end $$;

create or replace function public.unregister_push_token(p_token text)
returns void language sql security definer set search_path = public, extensions as $$
  delete from public.device_tokens where token = p_token and user_id = (select auth.uid());
$$;

-- ---------------------------------------------------------------------
-- 8. Private Realtime channel `order:{order_id}`.
--    Join / listen: the order's customer, the assigned rider (after acknowledging,
--    while active), that outlet's staff, admin.  Send `location`: the assigned rider only.
--    Also turn off "Allow public access" in Dashboard → Realtime → Settings.
-- ---------------------------------------------------------------------
create or replace function public.order_id_from_topic(p_topic text)
returns uuid language sql immutable set search_path = public, extensions as $$
  select case when p_topic ~ '^order:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
              then substr(p_topic, 7)::uuid end;
$$;

create or replace function public.can_broadcast_order(p_order_id uuid)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.orders o
    join public.delivery_assignments da on da.order_id = o.id and da.rider_id = o.rider_id and da.status = 'acknowledged'
    where o.id = p_order_id and o.rider_id = auth.uid()
      and o.status in ('accepted', 'preparing', 'ready', 'picked_up'));
$$;

create policy order_channel_listen on realtime.messages for select to authenticated
  using (realtime.messages.extension = 'broadcast'
         and public.can_view_order(public.order_id_from_topic((select realtime.topic()))));

create policy order_channel_send on realtime.messages for insert to authenticated
  with check (realtime.messages.extension = 'broadcast'
              and public.can_broadcast_order(public.order_id_from_topic((select realtime.topic()))));

-- ---------------------------------------------------------------------
-- 9. Grants
-- ---------------------------------------------------------------------
revoke execute on function public.notify_push_svc(uuid, text, jsonb)   from public, anon, authenticated;
revoke execute on function public.push_new_assignment()                from public, anon, authenticated;
revoke execute on function public.rider_heartbeat()                    from public, anon;
revoke execute on function public.reset_delivery_otp_attempts(uuid)    from public, anon;
revoke execute on function public.rider_home()                         from public, anon;
revoke execute on function public.rider_current_job()                  from public, anon;
revoke execute on function public.register_push_token(text, text)      from public, anon;
revoke execute on function public.unregister_push_token(text)          from public, anon;
revoke execute on function public.order_id_from_topic(text)            from public, anon;
revoke execute on function public.can_broadcast_order(uuid)            from public, anon;
grant execute on function public.rider_heartbeat()                     to authenticated;
grant execute on function public.reset_delivery_otp_attempts(uuid)     to authenticated;
grant execute on function public.rider_home()                          to authenticated;
grant execute on function public.rider_current_job()                   to authenticated;
grant execute on function public.register_push_token(text, text)       to authenticated;
grant execute on function public.unregister_push_token(text)           to authenticated;
grant execute on function public.order_id_from_topic(text)             to authenticated;
grant execute on function public.can_broadcast_order(uuid)             to authenticated;
