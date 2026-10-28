-- =====================================================================
-- Stage 4 — customer app support
--   addresses with plain lat/lng · Home feed · branch menu · order tracking
-- All functions act for auth.uid() only.
-- =====================================================================

-- Saved addresses with readable coordinates
create or replace function public.my_addresses()
returns table (id uuid, label text, line1 text, line2 text, landmark text, city text, pincode text,
               lat double precision, lng double precision, is_default boolean, created_at timestamptz)
language sql stable security definer set search_path = public, extensions as $$
  select a.id, a.label, a.line1, a.line2, a.landmark, a.city, a.pincode,
         st_y(a.location::geometry), st_x(a.location::geometry), a.is_default, a.created_at
  from public.addresses a
  where a.user_id = (select auth.uid())
  order by a.is_default desc, a.created_at desc;
$$;

-- Create or update an address. The first address (or p_default) becomes the default.
create or replace function public.save_address(
  p_id uuid, p_label text, p_line1 text, p_line2 text, p_landmark text, p_city text, p_pincode text,
  p_lat double precision, p_lng double precision, p_default boolean default false
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_uid uuid := (select auth.uid()); v_id uuid; v_default boolean;
begin
  if v_uid is null then perform public.app_error('UNAUTHORIZED'); end if;
  if coalesce(trim(p_line1), '') = '' or coalesce(trim(p_city), '') = '' then perform public.app_error('INVALID_INPUT', 'address required'); end if;
  if p_pincode !~ '^[1-9][0-9]{5}$' then perform public.app_error('INVALID_INPUT', 'pincode'); end if;
  if p_lat not between 6 and 37 or p_lng not between 68 and 98 then perform public.app_error('INVALID_INPUT', 'location must be in India'); end if;
  v_default := p_default or not exists (select 1 from public.addresses where user_id = v_uid and id is distinct from p_id);
  if v_default then update public.addresses set is_default = false where user_id = v_uid; end if;

  if p_id is null then
    insert into public.addresses (user_id, label, line1, line2, landmark, city, pincode, location, is_default)
    values (v_uid, coalesce(nullif(trim(p_label), ''), 'Home'), trim(p_line1), nullif(trim(p_line2), ''), nullif(trim(p_landmark), ''),
            trim(p_city), p_pincode, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, v_default)
    returning id into v_id;
  else
    update public.addresses set label = coalesce(nullif(trim(p_label), ''), 'Home'), line1 = trim(p_line1),
      line2 = nullif(trim(p_line2), ''), landmark = nullif(trim(p_landmark), ''), city = trim(p_city), pincode = p_pincode,
      location = st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
      is_default = v_default or is_default
    where id = p_id and user_id = v_uid returning id into v_id;
    if v_id is null then perform public.app_error('ADDRESS_NOT_FOUND'); end if;
  end if;
  return v_id;
end $$;

-- Home feed: serviceable outlets + what the tiles and filters need.
create or replace function public.home_outlets(p_lat double precision, p_lng double precision)
returns table (
  outlet_id uuid, brand_id uuid, brand_name text, outlet_name text, cover_url text,
  distance_m integer, eta_min integer, delivery_fee numeric, min_order_value numeric,
  is_open boolean, is_paused boolean, orders_30d bigint,
  categories text[], has_veg boolean, all_veg boolean, cuisines text
)
language sql stable security definer set search_path = public, extensions as $$
  select s.outlet_id, s.brand_id, s.brand_name, s.outlet_name,
         coalesce(s.logo_url, (select i.image_url from public.items i
                                where i.brand_id = s.brand_id and i.is_active and i.image_url is not null
                                order by i.sort_order limit 1)),
         s.distance_m, s.eta_min, s.delivery_fee, s.min_order_value, s.is_open, s.is_paused, s.orders_30d,
         coalesce((select array_agg(c.name order by c.sort_order) from public.categories c where c.brand_id = s.brand_id), '{}'),
         exists (select 1 from public.items i where i.brand_id = s.brand_id and i.is_active and i.is_veg),
         not exists (select 1 from public.items i where i.brand_id = s.brand_id and i.is_active and not i.is_veg),
         (select string_agg(c.name, ' · ' order by c.sort_order) from (select name, sort_order from public.categories
            where brand_id = s.brand_id order by sort_order limit 3) c)
  from public.serviceable_outlets(p_lat, p_lng) s;
$$;

-- One branch's menu with effective (branch) prices and stock, plus header info for the customer's location.
create or replace function public.outlet_menu(p_outlet uuid, p_lat double precision default null, p_lng double precision default null)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_o record; v_dist integer; v_today record;
begin
  select o.*, b.name as brand_name, b.status as brand_status into v_o
  from public.outlets o join public.brands b on b.id = o.brand_id where o.id = p_outlet;
  if not found or v_o.status <> 'active' or v_o.brand_status <> 'active' then perform public.app_error('OUTLET_UNAVAILABLE'); end if;

  if p_lat is not null and p_lng is not null then
    v_dist := round(st_distance(v_o.location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography))::int;
  end if;
  select min(opens_at) as opens_at, max(closes_at) as closes_at into v_today from public.outlet_hours
  where outlet_id = p_outlet and weekday = extract(dow from (now() at time zone 'Asia/Kolkata'))::int;

  return jsonb_build_object(
    'outlet', jsonb_build_object(
      'id', v_o.id, 'name', v_o.name, 'brandName', v_o.brand_name, 'address', v_o.address,
      'isOpen', public.is_outlet_open(v_o.id), 'isPaused', v_o.is_paused,
      'opensAt', v_today.opens_at, 'closesAt', v_today.closes_at,
      'distanceM', v_dist, 'etaMin', case when v_dist is not null then public.eta_minutes(v_dist) end,
      'deliveryFee', case when v_dist is not null then public.delivery_fee_for(v_dist) end,
      'serviceable', v_dist is not null and v_dist <= v_o.delivery_radius_m,
      'minOrderValue', v_o.min_order_value),
    'categories', coalesce((
      select jsonb_agg(cat order by sort_key) from (
        select coalesce(c.sort_order, 999) as sort_key,
               jsonb_build_object('id', coalesce(c.id::text, 'other'), 'name', c.name, 'items', jsonb_agg(
                 jsonb_build_object(
                   'id', i.id, 'name', i.name, 'description', i.description, 'imageUrl', i.image_url, 'isVeg', i.is_veg,
                   'price', coalesce(ov.price, i.base_price), 'inStock', coalesce(ov.in_stock, true),
                   'variants', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'priceDelta', v.price_delta)
                                          order by v.price_delta, v.name) from public.item_variants v where v.item_id = i.id), '[]'::jsonb),
                   'addonGroups', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name, 'min', g.min_select, 'max', g.max_select,
                                    'addons', coalesce((select jsonb_agg(jsonb_build_object('id', a.id, 'name', a.name, 'price', a.price) order by a.price, a.name)
                                                        from public.addons a where a.group_id = g.id), '[]'::jsonb)) order by g.name)
                                    from public.addon_groups g where g.item_id = i.id), '[]'::jsonb)
                 ) order by i.sort_order, i.name)) as cat
        from public.items i
        left join public.categories c on c.id = i.category_id
        left join public.outlet_item_overrides ov on ov.outlet_id = p_outlet and ov.item_id = i.id
        where i.brand_id = v_o.brand_id and i.is_active
        group by c.id, c.name, c.sort_order
      ) x), '[]'::jsonb));
end $$;

-- Tracking for the customer's own order: delivery point, branch, and the rider while the order is active.
create or replace function public.order_tracking(p_order uuid)
returns jsonb
language plpgsql stable security definer set search_path = public, extensions as $$
declare v_o record; v_rider jsonb;
begin
  select o.*, ot.name as outlet_name, ot.phone as outlet_phone,
         st_y(ot.location::geometry) as outlet_lat, st_x(ot.location::geometry) as outlet_lng,
         st_y(o.delivery_location::geometry) as drop_lat, st_x(o.delivery_location::geometry) as drop_lng
    into v_o
  from public.orders o join public.outlets ot on ot.id = o.outlet_id
  where o.id = p_order and o.customer_id = (select auth.uid());
  if not found then perform public.app_error('ORDER_NOT_FOUND'); end if;

  if v_o.rider_id is not null and v_o.status in ('accepted', 'preparing', 'ready', 'picked_up') then
    select jsonb_build_object('name', r.full_name, 'vehicleNumber', r.vehicle_number, 'phone', r.phone,
             'lat', st_y(r.last_location::geometry), 'lng', st_x(r.last_location::geometry), 'lastSeenAt', r.last_seen_at)
      into v_rider from public.riders r where r.id = v_o.rider_id;
  end if;

  return jsonb_build_object(
    'orderId', v_o.id, 'status', v_o.status,
    'drop', jsonb_build_object('lat', v_o.drop_lat, 'lng', v_o.drop_lng),
    'outlet', jsonb_build_object('name', v_o.outlet_name, 'phone', v_o.outlet_phone, 'lat', v_o.outlet_lat, 'lng', v_o.outlet_lng),
    'rider', v_rider);
end $$;

revoke execute on function public.my_addresses() from public, anon;
revoke execute on function public.save_address(uuid, text, text, text, text, text, text, double precision, double precision, boolean) from public, anon;
revoke execute on function public.home_outlets(double precision, double precision) from public, anon;
revoke execute on function public.outlet_menu(uuid, double precision, double precision) from public, anon;
revoke execute on function public.order_tracking(uuid) from public, anon;
grant execute on function public.my_addresses() to authenticated;
grant execute on function public.save_address(uuid, text, text, text, text, text, text, double precision, double precision, boolean) to authenticated;
grant execute on function public.home_outlets(double precision, double precision) to authenticated;
grant execute on function public.outlet_menu(uuid, double precision, double precision) to authenticated;
grant execute on function public.order_tracking(uuid) to authenticated;
