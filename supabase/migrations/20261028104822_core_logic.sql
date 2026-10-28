-- =====================================================================
-- Stage 2 — core logic
--   serviceability · server-side pricing · checkout → paid order
--   order state machine · rider + merchant actions · OTP delivery
--   timers (assignment expiry, merchant timeout) · refund queue
-- Conventions:
--   *_svc functions are service-only (Edge Functions / cron).
--   Client-facing RPCs use auth.uid() and are granted to `authenticated`.
--   Errors are raised as short codes (e.g. OUTLET_CLOSED) for the apps to map to i18n strings.
-- =====================================================================

alter type public.refund_status add value if not exists 'initiated' after 'requested';

-- ---------------------------------------------------------------------
-- Checkouts: a priced cart waiting for payment. Becomes an order only when
-- the signature-verified Razorpay webhook confirms payment.
-- ---------------------------------------------------------------------
create type public.checkout_status as enum ('created', 'paid', 'expired');

create table public.checkouts (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references public.profiles (id) on delete cascade,
  outlet_id          uuid not null references public.outlets (id),
  address_id         uuid not null references public.addresses (id),
  lines              jsonb not null,            -- server-priced lines
  item_total         numeric(10,2) not null,
  delivery_fee       numeric(10,2) not null,
  platform_fee       numeric(10,2) not null,
  tax_total          numeric(10,2) not null,
  grand_total        numeric(10,2) not null,
  commission_amount  numeric(10,2) not null,
  distance_m         integer not null,
  notes              text check (char_length(notes) <= 300),
  razorpay_order_id  text unique,
  status             public.checkout_status not null default 'created',
  order_id           uuid references public.orders (id),
  created_at         timestamptz not null default now(),
  expires_at         timestamptz not null default now() + interval '15 minutes'
);
create index checkouts_customer_idx on public.checkouts (customer_id, created_at desc);
create index checkouts_outlet_idx on public.checkouts (outlet_id);
create index checkouts_address_idx on public.checkouts (address_id);
create index checkouts_order_idx on public.checkouts (order_id);
alter table public.checkouts enable row level security;
create policy checkouts_own_read on public.checkouts for select to authenticated
  using (customer_id = (select auth.uid()) or public.is_admin());

alter table public.orders add column checkout_id uuid unique references public.checkouts (id);
alter table public.order_otps add column failed_attempts integer not null default 0;

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.app_error(p_code text, p_detail text default null)
returns void language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = p_code, detail = coalesce(p_detail, '');
end $$;

create or replace function public.is_outlet_open(p_outlet uuid, p_at timestamptz default now())
returns boolean language sql stable set search_path = public, extensions as $$
  select exists (
    select 1 from public.outlet_hours h
    where h.outlet_id = p_outlet
      and h.weekday = extract(dow from (p_at at time zone 'Asia/Kolkata'))::int
      and (p_at at time zone 'Asia/Kolkata')::time >= h.opens_at
      and (p_at at time zone 'Asia/Kolkata')::time <  h.closes_at
  );
$$;

-- Delivery fee from the platform slab: base fee up to base_km, then per started km.
create or replace function public.delivery_fee_for(p_distance_m integer)
returns numeric language sql stable set search_path = public, extensions as $$
  select case
    when p_distance_m <= (s.value->>'base_km')::numeric * 1000 then (s.value->>'base_fee')::numeric
    else (s.value->>'base_fee')::numeric
         + ceil((p_distance_m - (s.value->>'base_km')::numeric * 1000) / 1000.0) * (s.value->>'per_km')::numeric
  end
  from public.platform_settings s where s.key = 'delivery_fee';
$$;

-- Rough ETA: 15 min prep + 3 min per km.
create or replace function public.eta_minutes(p_distance_m integer)
returns integer language sql immutable as $$ select 15 + ceil(p_distance_m / 1000.0 * 3)::int $$;

create or replace function public.actor_is_admin(p_actor uuid)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists (select 1 from public.profiles where id = p_actor and role = 'admin' and is_active);
$$;

create or replace function public.actor_manages_outlet(p_actor uuid, p_outlet uuid)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select exists (
    select 1 from public.merchant_staff s
    join public.outlets o on o.brand_id = s.brand_id
    join public.profiles p on p.id = s.user_id and p.is_active
    where s.user_id = p_actor and o.id = p_outlet and (s.outlet_id is null or s.outlet_id = o.id)
  );
$$;

-- ---------------------------------------------------------------------
-- Serviceability: outlets that deliver to a point, with distance, ETA, fee.
-- orders_30d powers the "Most Ordered" tile.
-- ---------------------------------------------------------------------
create or replace function public.serviceable_outlets(p_lat double precision, p_lng double precision)
returns table (
  outlet_id uuid, brand_id uuid, brand_name text, outlet_name text, logo_url text,
  distance_m integer, eta_min integer, delivery_fee numeric, min_order_value numeric,
  is_open boolean, is_paused boolean, orders_30d bigint
)
language sql stable security definer set search_path = public, extensions as $$
  with pt as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select o.id, b.id, b.name, o.name, b.logo_url,
         round(st_distance(o.location, pt.g))::int,
         public.eta_minutes(round(st_distance(o.location, pt.g))::int),
         public.delivery_fee_for(round(st_distance(o.location, pt.g))::int),
         o.min_order_value,
         public.is_outlet_open(o.id), o.is_paused,
         (select count(*) from public.orders x
           where x.outlet_id = o.id and x.status = 'delivered' and x.delivered_at > now() - interval '30 days')
  from public.outlets o
  join public.brands b on b.id = o.brand_id
  cross join pt
  where o.status = 'active' and b.status = 'active'
    and st_dwithin(o.location, pt.g, o.delivery_radius_m)
  order by 6;
$$;

-- ---------------------------------------------------------------------
-- Pricing — the ONLY place totals are computed.
-- p_lines: [{"itemId": uuid, "variantId": uuid|null, "addonIds": [uuid], "qty": int}]
-- ---------------------------------------------------------------------
create or replace function public.price_cart_svc(
  p_customer uuid, p_outlet uuid, p_address uuid, p_lines jsonb, p_at timestamptz default now()
) returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_outlet      record;
  v_addr        record;
  v_distance    integer;
  v_line        jsonb;
  v_item        record;
  v_variant_id   uuid;
  v_variant_name text;
  v_variant_delta numeric(10,2);
  v_ov_price    numeric(10,2);
  v_ov_in_stock boolean;
  v_qty         integer;
  v_unit        numeric(10,2);
  v_addons      jsonb;
  v_addon_sum   numeric(10,2);
  v_group       record;
  v_picked      integer;
  v_out_lines   jsonb := '[]'::jsonb;
  v_item_total  numeric(10,2) := 0;
  v_fee         numeric(10,2);
  v_platform    numeric(10,2);
  v_gst_pct     numeric;
  v_tax         numeric(10,2);
  v_commission  numeric(10,2);
begin
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then
    perform public.app_error('CART_EMPTY');
  end if;
  if jsonb_array_length(p_lines) > 30 then perform public.app_error('CART_TOO_LARGE'); end if;

  select o.*, b.status as brand_status, b.commission_pct
    into v_outlet
  from public.outlets o join public.brands b on b.id = o.brand_id
  where o.id = p_outlet;
  if not found or v_outlet.status <> 'active' or v_outlet.brand_status <> 'active' then
    perform public.app_error('OUTLET_UNAVAILABLE');
  end if;
  if v_outlet.is_paused then perform public.app_error('OUTLET_PAUSED'); end if;
  if not public.is_outlet_open(p_outlet, p_at) then perform public.app_error('OUTLET_CLOSED'); end if;

  select * into v_addr from public.addresses where id = p_address and user_id = p_customer;
  if not found then perform public.app_error('ADDRESS_NOT_FOUND'); end if;
  v_distance := round(st_distance(v_outlet.location, v_addr.location))::int;
  if v_distance > v_outlet.delivery_radius_m then perform public.app_error('OUT_OF_DELIVERY_AREA'); end if;

  for v_line in select * from jsonb_array_elements(p_lines) loop
    v_qty := coalesce((v_line->>'qty')::int, 0);
    if v_qty < 1 or v_qty > 20 then perform public.app_error('INVALID_QUANTITY'); end if;

    select * into v_item from public.items
    where id = (v_line->>'itemId')::uuid and brand_id = v_outlet.brand_id and is_active;
    if not found then perform public.app_error('ITEM_UNAVAILABLE', v_line->>'itemId'); end if;

    v_ov_price := null; v_ov_in_stock := true;
    select price, in_stock into v_ov_price, v_ov_in_stock
    from public.outlet_item_overrides where outlet_id = p_outlet and item_id = v_item.id;
    if not coalesce(v_ov_in_stock, true) then perform public.app_error('ITEM_OUT_OF_STOCK', v_item.name); end if;
    v_unit := coalesce(v_ov_price, v_item.base_price);

    -- Variant: required when the item has variants
    v_variant_id := null; v_variant_name := null; v_variant_delta := 0;
    if exists (select 1 from public.item_variants where item_id = v_item.id) then
      select id, name, price_delta into v_variant_id, v_variant_name, v_variant_delta from public.item_variants
      where id = nullif(v_line->>'variantId', '')::uuid and item_id = v_item.id;
      if v_variant_id is null then perform public.app_error('VARIANT_REQUIRED', v_item.name); end if;
      v_unit := v_unit + v_variant_delta;
    elsif nullif(v_line->>'variantId', '') is not null then
      perform public.app_error('INVALID_VARIANT', v_item.name);
    end if;

    -- Add-ons: each must belong to this item; group min/max enforced
    v_addons := '[]'::jsonb; v_addon_sum := 0;
    if exists (select 1 from jsonb_array_elements_text(coalesce(v_line->'addonIds', '[]'::jsonb)) a
               where not exists (select 1 from public.addons ad join public.addon_groups g on g.id = ad.group_id
                                 where ad.id = a::uuid and g.item_id = v_item.id)) then
      perform public.app_error('INVALID_ADDON', v_item.name);
    end if;
    for v_group in select * from public.addon_groups where item_id = v_item.id loop
      select count(*) into v_picked from public.addons ad
      where ad.group_id = v_group.id
        and ad.id::text in (select jsonb_array_elements_text(coalesce(v_line->'addonIds', '[]'::jsonb)));
      if v_picked < v_group.min_select or v_picked > v_group.max_select then
        perform public.app_error('ADDON_SELECTION_INVALID', v_group.name);
      end if;
    end loop;
    select coalesce(jsonb_agg(jsonb_build_object('id', ad.id, 'name', ad.name, 'price', ad.price) order by ad.name), '[]'::jsonb),
           coalesce(sum(ad.price), 0)
      into v_addons, v_addon_sum
    from public.addons ad
    where ad.id::text in (select distinct jsonb_array_elements_text(coalesce(v_line->'addonIds', '[]'::jsonb)));
    v_unit := v_unit + v_addon_sum;

    v_out_lines := v_out_lines || jsonb_build_object(
      'itemId', v_item.id, 'name', v_item.name, 'isVeg', v_item.is_veg,
      'variantId', v_variant_id, 'variantName', v_variant_name,
      'addons', v_addons, 'unitPrice', v_unit, 'qty', v_qty, 'lineTotal', v_unit * v_qty);
    v_item_total := v_item_total + v_unit * v_qty;
  end loop;

  if v_item_total < v_outlet.min_order_value then
    perform public.app_error('BELOW_MIN_ORDER', v_outlet.min_order_value::text);
  end if;

  v_fee        := public.delivery_fee_for(v_distance);
  select coalesce((value->>'amount')::numeric, 0) into v_platform from public.platform_settings where key = 'platform_fee';
  select coalesce((value->>'food_gst_pct')::numeric, 0) into v_gst_pct from public.platform_settings where key = 'tax';
  v_tax        := round(v_item_total * coalesce(v_gst_pct, 0) / 100, 2);
  v_commission := round(v_item_total * v_outlet.commission_pct / 100, 2);

  return jsonb_build_object(
    'outletId', p_outlet, 'addressId', p_address, 'distanceM', v_distance, 'etaMin', public.eta_minutes(v_distance),
    'lines', v_out_lines,
    'itemTotal', v_item_total, 'deliveryFee', v_fee, 'platformFee', coalesce(v_platform, 0), 'taxTotal', v_tax,
    'grandTotal', v_item_total + v_fee + coalesce(v_platform, 0) + v_tax,
    'commissionAmount', v_commission);
end $$;

-- Customer-facing quote (same numbers the checkout will charge). Commission is not shown to customers.
create or replace function public.quote_cart(p_outlet uuid, p_address uuid, p_lines jsonb)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select public.price_cart_svc((select auth.uid()), p_outlet, p_address, p_lines) - 'commissionAmount';
$$;

-- Edge Function `checkout-create`: price and store a checkout (Razorpay order id is attached after).
create or replace function public.create_checkout_svc(
  p_customer uuid, p_outlet uuid, p_address uuid, p_lines jsonb, p_notes text default null
) returns public.checkouts
language plpgsql security definer set search_path = public, extensions as $$
declare v_q jsonb; v_row public.checkouts;
begin
  if not exists (select 1 from public.profiles where id = p_customer and role = 'customer' and is_active) then
    perform public.app_error('NOT_A_CUSTOMER');
  end if;
  v_q := public.price_cart_svc(p_customer, p_outlet, p_address, p_lines);
  insert into public.checkouts (customer_id, outlet_id, address_id, lines, item_total, delivery_fee, platform_fee,
                                tax_total, grand_total, commission_amount, distance_m, notes)
  values (p_customer, p_outlet, p_address, v_q->'lines', (v_q->>'itemTotal')::numeric, (v_q->>'deliveryFee')::numeric,
          (v_q->>'platformFee')::numeric, (v_q->>'taxTotal')::numeric, (v_q->>'grandTotal')::numeric,
          (v_q->>'commissionAmount')::numeric, (v_q->>'distanceM')::int, nullif(trim(p_notes), ''))
  returning * into v_row;
  return v_row;
end $$;

-- Webhook: payment captured → create the order (idempotent). Returns the order id.
create or replace function public.finalize_checkout_svc(
  p_razorpay_order_id text, p_razorpay_payment_id text, p_amount_paise bigint, p_payload jsonb
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_c     public.checkouts;
  v_addr  public.addresses;
  v_phone text;
  v_order uuid;
begin
  select * into v_c from public.checkouts where razorpay_order_id = p_razorpay_order_id for update;
  if not found then perform public.app_error('CHECKOUT_NOT_FOUND', p_razorpay_order_id); end if;
  if v_c.status = 'paid' then return v_c.order_id; end if;            -- duplicate webhook
  if round(v_c.grand_total * 100)::bigint <> p_amount_paise then
    perform public.app_error('AMOUNT_MISMATCH', format('%s vs %s', round(v_c.grand_total * 100), p_amount_paise));
  end if;

  select * into v_addr from public.addresses where id = v_c.address_id;
  select phone into v_phone from public.profiles where id = v_c.customer_id;

  insert into public.orders (customer_id, outlet_id, status, delivery_location, address_snapshot, customer_phone,
                             item_total, delivery_fee, platform_fee, tax_total, grand_total, commission_amount,
                             notes, checkout_id)
  values (v_c.customer_id, v_c.outlet_id, 'placed', v_addr.location,
          jsonb_build_object('label', v_addr.label, 'line1', v_addr.line1, 'line2', v_addr.line2,
                             'landmark', v_addr.landmark, 'city', v_addr.city, 'pincode', v_addr.pincode),
          coalesce(v_phone, ''), v_c.item_total, v_c.delivery_fee, v_c.platform_fee, v_c.tax_total, v_c.grand_total,
          v_c.commission_amount, v_c.notes, v_c.id)
  returning id into v_order;

  insert into public.order_items (order_id, item_id, name, variant_name, addons, unit_price, quantity, line_total)
  select v_order, (l->>'itemId')::uuid, l->>'name', l->>'variantName', coalesce(l->'addons', '[]'::jsonb),
         (l->>'unitPrice')::numeric, (l->>'qty')::int, (l->>'lineTotal')::numeric
  from jsonb_array_elements(v_c.lines) l;

  insert into public.payments (order_id, razorpay_order_id, razorpay_payment_id, amount, status, raw_webhook)
  values (v_order, p_razorpay_order_id, p_razorpay_payment_id, v_c.grand_total, 'paid', p_payload);

  insert into public.order_status_events (order_id, from_status, to_status, actor_id, note)
  values (v_order, null, 'placed', v_c.customer_id, 'payment captured');

  update public.checkouts set status = 'paid', order_id = v_order where id = v_c.id;
  return v_order;
end $$;

-- ---------------------------------------------------------------------
-- Order state machine. Every transition goes through here.
--   placed    → accepted | rejected (staff/admin, or system timeout) | cancelled (customer/admin)
--   accepted  → preparing (staff/admin)      preparing → ready (staff/admin)
--   ready     → picked_up (assigned rider with acknowledged assignment, or admin)
--   picked_up → delivered  only via complete_delivery_svc (OTP)
--   accepted|preparing|ready → cancelled (admin only; refund decided by admin)
-- Returns {orderId, from, to, riderId, needsManualAssign, refundQueued}.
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
    when v_from in ('accepted', 'preparing', 'ready') and p_to = 'cancelled' then v_is_admin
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

-- Client RPC (merchant accept/reject/preparing/ready, customer cancel, rider picked up).
create or replace function public.order_transition(p_order uuid, p_to public.order_status, p_note text default null)
returns jsonb language sql security definer set search_path = public, extensions as $$
  select public.transition_order_svc(p_order, p_to, (select auth.uid()), left(p_note, 300));
$$;

-- Delivery completion with the customer's 4-digit OTP (called by Edge Function `complete-delivery`).
-- 5 wrong attempts lock the OTP; the merchant/admin must then help.
create or replace function public.complete_delivery_svc(p_order uuid, p_rider uuid, p_otp text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_o public.orders; v_otp public.order_otps;
begin
  select * into v_o from public.orders where id = p_order for update;
  if not found or v_o.rider_id is distinct from p_rider then perform public.app_error('ORDER_NOT_FOUND'); end if;
  if v_o.status <> 'picked_up' then perform public.app_error('TRANSITION_NOT_ALLOWED', v_o.status::text || ' → delivered'); end if;

  select * into v_otp from public.order_otps where order_id = p_order for update;
  if v_otp.failed_attempts >= 5 then perform public.app_error('OTP_LOCKED'); end if;
  if p_otp is null or p_otp !~ '^\d{4}$' or p_otp <> v_otp.delivery_otp then
    update public.order_otps set failed_attempts = failed_attempts + 1 where order_id = p_order;
    return jsonb_build_object('ok', false, 'error', 'OTP_INVALID', 'attemptsLeft', 4 - v_otp.failed_attempts);
  end if;

  update public.orders set status = 'delivered', delivered_at = now(), closed_at = now() where id = p_order;
  insert into public.order_status_events (order_id, from_status, to_status, actor_id, note)
  values (p_order, 'picked_up', 'delivered', p_rider, 'otp verified');
  update public.delivery_assignments set status = 'completed'
   where order_id = p_order and rider_id = p_rider and status = 'acknowledged';
  return jsonb_build_object('ok', true, 'orderId', p_order);
end $$;

-- ---------------------------------------------------------------------
-- Rider actions
-- ---------------------------------------------------------------------
create or replace function public.set_rider_online(p_online boolean)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.riders r set is_online = p_online, last_seen_at = now()
  from public.profiles p
  where r.id = (select auth.uid()) and p.id = r.id and p.is_active and r.status = 'active';
  if not found then perform public.app_error('RIDER_NOT_ACTIVE'); end if;
  return p_online;
end $$;

create or replace function public.acknowledge_assignment(p_assignment uuid)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_a public.delivery_assignments;
begin
  select * into v_a from public.delivery_assignments
  where id = p_assignment and rider_id = (select auth.uid()) for update;
  if not found then perform public.app_error('ASSIGNMENT_NOT_FOUND'); end if;
  if v_a.status = 'acknowledged' then return jsonb_build_object('ok', true, 'orderId', v_a.order_id); end if;
  if v_a.status <> 'pending_ack' or v_a.ack_deadline < now() then perform public.app_error('ASSIGNMENT_EXPIRED'); end if;
  update public.delivery_assignments set status = 'acknowledged', acknowledged_at = now() where id = p_assignment;
  return jsonb_build_object('ok', true, 'orderId', v_a.order_id);
end $$;

-- Called by the rider app at most every 30 s while on an order (live position goes over Realtime broadcast).
create or replace function public.update_rider_location(p_lat double precision, p_lng double precision)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare v_pt geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography; v_order uuid;
begin
  update public.riders set last_location = v_pt, last_seen_at = now()
  where id = (select auth.uid()) and (last_seen_at is null or last_seen_at < now() - interval '25 seconds');
  if not found then return; end if;                       -- throttled or not a rider
  select id into v_order from public.orders
  where rider_id = (select auth.uid()) and status in ('ready', 'picked_up') limit 1;
  if v_order is not null then
    insert into public.rider_location_trail (order_id, rider_id, location) values (v_order, (select auth.uid()), v_pt);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Merchant: assign or reassign a rider by hand (any time before pickup)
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

  select coalesce((value->>'ack_timeout_s')::int, 60) into v_timeout from public.platform_settings where key = 'assignment';
  update public.delivery_assignments set status = 'reassigned'
   where order_id = p_order and status in ('pending_ack', 'acknowledged');
  insert into public.delivery_assignments (order_id, rider_id, assigned_by, ack_deadline)
  values (p_order, p_rider, (select auth.uid()), now() + make_interval(secs => coalesce(v_timeout, 60)));
  update public.orders set rider_id = p_rider where id = p_order;
  return jsonb_build_object('ok', true, 'orderId', p_order, 'riderId', p_rider);
end $$;

-- ---------------------------------------------------------------------
-- Timers (pg_cron every 30 s): assignment expiry, merchant accept-timeout,
-- checkout expiry. Returns a summary; the refund worker is pinged when refunds wait.
-- ---------------------------------------------------------------------
create or replace function public.run_order_timers_svc()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare
  v_unassigned uuid[];
  v_timed_out  int := 0;
  v_o          record;
  v_expired_ch int;
begin
  select coalesce(array_agg(x), '{}') into v_unassigned from public.expire_stale_assignments() x;

  for v_o in
    select o.id from public.orders o join public.outlets ot on ot.id = o.outlet_id
    where o.status = 'placed' and o.placed_at < now() - make_interval(secs => ot.accept_timeout_s)
    for update of o skip locked
  loop
    perform public.transition_order_svc(v_o.id, 'rejected', null, 'merchant_timeout');
    v_timed_out := v_timed_out + 1;
  end loop;

  update public.checkouts set status = 'expired' where status = 'created' and expires_at < now() - interval '1 hour';
  get diagnostics v_expired_ch = row_count;

  return jsonb_build_object('unassigned', to_jsonb(v_unassigned), 'timedOut', v_timed_out,
                            'checkoutsExpired', v_expired_ch,
                            'refundsWaiting', (select count(*) from public.refunds where status = 'requested'));
end $$;

-- Refund worker bookkeeping
create or replace function public.mark_refund_svc(p_refund uuid, p_status public.refund_status, p_razorpay_refund_id text default null)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  update public.refunds set status = p_status, razorpay_refund_id = coalesce(p_razorpay_refund_id, razorpay_refund_id)
  where id = p_refund;
  if p_status = 'processed' then
    update public.payments p set status = 'refunded', updated_at = now()
    from public.refunds r where r.id = p_refund and p.id = r.payment_id;
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Grants: *_svc and helpers are service-only; RPCs for signed-in users.
-- ---------------------------------------------------------------------
revoke execute on function public.app_error(text, text)                                  from public, anon, authenticated;
revoke execute on function public.actor_is_admin(uuid)                                   from public, anon, authenticated;
revoke execute on function public.actor_manages_outlet(uuid, uuid)                       from public, anon, authenticated;
revoke execute on function public.price_cart_svc(uuid, uuid, uuid, jsonb, timestamptz)   from public, anon, authenticated;
revoke execute on function public.create_checkout_svc(uuid, uuid, uuid, jsonb, text)     from public, anon, authenticated;
revoke execute on function public.finalize_checkout_svc(text, text, bigint, jsonb)       from public, anon, authenticated;
revoke execute on function public.transition_order_svc(uuid, public.order_status, uuid, text) from public, anon, authenticated;
revoke execute on function public.complete_delivery_svc(uuid, uuid, text)                from public, anon, authenticated;
revoke execute on function public.run_order_timers_svc()                                 from public, anon, authenticated;
revoke execute on function public.mark_refund_svc(uuid, public.refund_status, text)      from public, anon, authenticated;

revoke execute on function public.serviceable_outlets(double precision, double precision) from public, anon;
revoke execute on function public.quote_cart(uuid, uuid, jsonb)                           from public, anon;
revoke execute on function public.order_transition(uuid, public.order_status, text)       from public, anon;
revoke execute on function public.set_rider_online(boolean)                               from public, anon;
revoke execute on function public.acknowledge_assignment(uuid)                            from public, anon;
revoke execute on function public.update_rider_location(double precision, double precision) from public, anon;
revoke execute on function public.assign_rider_manually(uuid, uuid)                       from public, anon;
revoke execute on function public.is_outlet_open(uuid, timestamptz)                       from public, anon;
grant execute on function public.serviceable_outlets(double precision, double precision)  to authenticated;
grant execute on function public.quote_cart(uuid, uuid, jsonb)                            to authenticated;
grant execute on function public.order_transition(uuid, public.order_status, text)        to authenticated;
grant execute on function public.set_rider_online(boolean)                                to authenticated;
grant execute on function public.acknowledge_assignment(uuid)                             to authenticated;
grant execute on function public.update_rider_location(double precision, double precision) to authenticated;
grant execute on function public.assign_rider_manually(uuid, uuid)                        to authenticated;
grant execute on function public.is_outlet_open(uuid, timestamptz)                        to authenticated;

alter publication supabase_realtime add table public.checkouts;
