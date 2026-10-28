-- Admin restaurants screen: outlets with readable coordinates (geography is returned as binary by the API).
create or replace function public.admin_outlets()
returns table (
  id uuid, brand_id uuid, name text, address text, phone text, lat double precision, lng double precision,
  delivery_radius_m integer, min_order_value numeric, accept_timeout_s integer, is_paused boolean,
  status public.entity_status, created_at timestamptz
)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  return query
  select o.id, o.brand_id, o.name, o.address, o.phone,
         st_y(o.location::geometry), st_x(o.location::geometry),
         o.delivery_radius_m, o.min_order_value, o.accept_timeout_s, o.is_paused, o.status, o.created_at
  from public.outlets o
  order by o.created_at;
end $$;

-- Create or update an outlet from plain lat/lng (admin only).
create or replace function public.admin_save_outlet(
  p_id uuid, p_brand uuid, p_name text, p_address text, p_phone text, p_lat double precision, p_lng double precision,
  p_radius_m integer, p_min_order numeric, p_accept_timeout_s integer, p_status public.entity_status
) returns uuid
language plpgsql security definer set search_path = public, extensions as $$
declare v_id uuid; v_pt geography;
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  if coalesce(trim(p_name), '') = '' or coalesce(trim(p_address), '') = '' then perform public.app_error('INVALID_INPUT', 'name and address required'); end if;
  if p_lat not between 6 and 37 or p_lng not between 68 and 98 then perform public.app_error('INVALID_INPUT', 'location must be in India'); end if;
  if p_radius_m not between 500 and 20000 or p_min_order < 0 or p_accept_timeout_s not between 60 and 900 then
    perform public.app_error('INVALID_INPUT', 'value out of range');
  end if;
  v_pt := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
  if p_id is null then
    insert into public.outlets (brand_id, name, address, phone, location, delivery_radius_m, min_order_value, accept_timeout_s, status)
    values (p_brand, trim(p_name), trim(p_address), nullif(trim(p_phone), ''), v_pt, p_radius_m, p_min_order, p_accept_timeout_s, p_status)
    returning id into v_id;
  else
    update public.outlets set name = trim(p_name), address = trim(p_address), phone = nullif(trim(p_phone), ''),
      location = v_pt, delivery_radius_m = p_radius_m, min_order_value = p_min_order,
      accept_timeout_s = p_accept_timeout_s, status = p_status
    where id = p_id returning id into v_id;
    if v_id is null then perform public.app_error('NOT_FOUND'); end if;
  end if;
  return v_id;
end $$;

revoke execute on function public.admin_outlets() from public, anon;
revoke execute on function public.admin_save_outlet(uuid, uuid, text, text, text, double precision, double precision, integer, numeric, integer, public.entity_status) from public, anon;
grant execute on function public.admin_outlets() to authenticated;
grant execute on function public.admin_save_outlet(uuid, uuid, text, text, text, double precision, double precision, integer, numeric, integer, public.entity_status) to authenticated;
