-- =====================================================================
-- Stage 3 — web app support (admin + merchant)
--   promo banners · public-media bucket · rider status guard
--   my_outlets · admin cancel/refund/retry · settings · reports
-- =====================================================================

-- ---------------------------------------------------------------------
-- Promo banners (admin-managed; no coupon logic in Phase 1)
-- ---------------------------------------------------------------------
create table public.banners (
  id          uuid primary key default gen_random_uuid(),
  title       text not null check (char_length(title) <= 60),
  subtitle    text check (char_length(subtitle) <= 120),
  image_url   text,
  link_type   text not null default 'none' check (link_type in ('none', 'outlet', 'url')),
  link_value  text,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  starts_at   timestamptz,
  ends_at     timestamptz,
  created_at  timestamptz not null default now()
);
alter table public.banners enable row level security;
create policy banners_read on public.banners for select to authenticated
  using ((is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now()))
         or public.is_admin());
create policy banners_admin_write on public.banners for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- Public images (banners, brand logos, dish photos).
-- Paths: banners/{file} (admin) · brands/{brand_id}/{file} (that brand's owners, admin)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('public-media', 'public-media', true, 3145728, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create policy public_media_write on storage.objects for insert to authenticated
  with check (bucket_id = 'public-media' and (public.is_admin() or (
    (storage.foldername(name))[1] = 'brands'
    and (storage.foldername(name))[2] in (select b::text from public.owner_brand_ids() b))));
create policy public_media_update on storage.objects for update to authenticated
  using (bucket_id = 'public-media' and (public.is_admin() or (
    (storage.foldername(name))[1] = 'brands'
    and (storage.foldername(name))[2] in (select b::text from public.owner_brand_ids() b))));
create policy public_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'public-media' and (public.is_admin() or (
    (storage.foldername(name))[1] = 'brands'
    and (storage.foldername(name))[2] in (select b::text from public.owner_brand_ids() b))));

-- ---------------------------------------------------------------------
-- Rider status, verification and brand change only through the
-- rider-admin Edge Function (which enforces documents + verification).
-- Owners may still edit name / vehicle number directly.
-- ---------------------------------------------------------------------
create or replace function public.protect_rider_fields()
returns trigger language plpgsql security invoker set search_path = public, extensions as $$
begin
  if current_user = 'authenticated' and (
       new.status is distinct from old.status
    or new.brand_id is distinct from old.brand_id
    or new.bg_verified_by is distinct from old.bg_verified_by
    or new.bg_verified_at is distinct from old.bg_verified_at
    or new.is_online is distinct from old.is_online
    or new.phone is distinct from old.phone
  ) then
    raise exception 'Use the rider onboarding actions to change status, verification or phone';
  end if;
  return new;
end $$;
create trigger riders_protect_fields before update on public.riders
  for each row execute function public.protect_rider_fields();

-- ---------------------------------------------------------------------
-- Outlets the signed-in merchant can work with (branch selector)
-- ---------------------------------------------------------------------
create or replace function public.my_outlets()
returns table (outlet_id uuid, outlet_name text, brand_id uuid, brand_name text, is_owner boolean,
               is_paused boolean, status public.entity_status, accept_timeout_s integer)
language sql stable security definer set search_path = public, extensions as $$
  select o.id, o.name, b.id, b.name,
         exists (select 1 from public.merchant_staff s2
                 where s2.user_id = (select auth.uid()) and s2.brand_id = b.id and s2.outlet_id is null),
         o.is_paused, o.status, o.accept_timeout_s
  from public.outlets o
  join public.brands b on b.id = o.brand_id
  where o.id in (select public.staff_outlet_ids())
  order by b.name, o.name;
$$;

-- ---------------------------------------------------------------------
-- Admin actions
-- ---------------------------------------------------------------------
-- Cancel an accepted/preparing/ready order; admin decides whether to refund in full.
create or replace function public.admin_cancel_order(p_order uuid, p_refund boolean, p_reason text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_res jsonb; v_refund boolean := false;
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  if coalesce(trim(p_reason), '') = '' then perform public.app_error('INVALID_INPUT', 'reason required'); end if;
  v_res := public.transition_order_svc(p_order, 'cancelled', (select auth.uid()), left(p_reason, 300));
  if p_refund and not (v_res->>'refundQueued')::boolean then
    insert into public.refunds (payment_id, amount, status, reason, created_by)
    select p.id, p.amount, 'requested', 'admin: ' || left(p_reason, 280), (select auth.uid())
    from public.payments p
    where p.order_id = p_order and p.status = 'paid'
      and not exists (select 1 from public.refunds r where r.payment_id = p.id and r.status <> 'failed');
    v_refund := found;
  end if;
  return v_res || jsonb_build_object('refundQueued', (v_res->>'refundQueued')::boolean or v_refund);
end $$;

-- Put a failed refund back in the queue (the cron worker sends it again).
create or replace function public.retry_refund(p_refund uuid)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  update public.refunds set status = 'requested' where id = p_refund and status = 'failed';
  if not found then perform public.app_error('INVALID_INPUT', 'only failed refunds can be retried'); end if;
end $$;

-- Validated platform settings update (keeps the JSON shapes pricing depends on).
create or replace function public.admin_update_settings(
  p_base_km numeric, p_base_fee numeric, p_per_km numeric, p_platform_fee numeric,
  p_gst_pct numeric, p_ack_timeout_s integer
) returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  if p_base_km < 0 or p_base_fee < 0 or p_per_km < 0 or p_platform_fee < 0
     or p_gst_pct < 0 or p_gst_pct > 28 or p_ack_timeout_s < 30 or p_ack_timeout_s > 300 then
    perform public.app_error('INVALID_INPUT', 'value out of range');
  end if;
  update public.platform_settings set value = jsonb_build_object('base_km', p_base_km, 'base_fee', p_base_fee, 'per_km', p_per_km), updated_at = now() where key = 'delivery_fee';
  update public.platform_settings set value = jsonb_build_object('amount', p_platform_fee), updated_at = now() where key = 'platform_fee';
  update public.platform_settings set value = jsonb_build_object('food_gst_pct', p_gst_pct), updated_at = now() where key = 'tax';
  update public.platform_settings set value = jsonb_build_object('ack_timeout_s', p_ack_timeout_s), updated_at = now() where key = 'assignment';
end $$;

-- ---------------------------------------------------------------------
-- Reports
-- ---------------------------------------------------------------------
-- Weekly settlement (admin): per outlet, delivered orders in an IST date range.
-- Restaurant gets item total + delivery fee − commission. Platform keeps commission + platform fee.
create or replace function public.settlement_report(p_from date, p_to date)
returns table (brand_name text, outlet_name text, orders bigint, item_total numeric, delivery_fee numeric,
               commission numeric, platform_fee numeric, tax_total numeric, collected numeric, restaurant_payout numeric)
language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  return query
  select b.name, o.name, count(x.id),
         coalesce(sum(x.item_total), 0), coalesce(sum(x.delivery_fee), 0), coalesce(sum(x.commission_amount), 0),
         coalesce(sum(x.platform_fee), 0), coalesce(sum(x.tax_total), 0), coalesce(sum(x.grand_total), 0),
         coalesce(sum(x.item_total + x.delivery_fee - x.commission_amount), 0)
  from public.outlets o
  join public.brands b on b.id = o.brand_id
  left join public.orders x on x.outlet_id = o.id and x.status = 'delivered'
       and (x.delivered_at at time zone 'Asia/Kolkata')::date between p_from and p_to
  group by b.name, o.name
  order by b.name, o.name;
end $$;

-- Deliveries per rider (merchant staff see their brand; admin sees all). No earnings — restaurants pay riders.
create or replace function public.rider_delivery_report(p_from date, p_to date)
returns table (rider_id uuid, rider_name text, brand_name text, status public.rider_status, deliveries bigint,
               last_delivery timestamptz)
language sql stable security definer set search_path = public, extensions as $$
  select r.id, r.full_name, b.name, r.status,
         count(x.id) filter (where x.status = 'delivered'
           and (x.delivered_at at time zone 'Asia/Kolkata')::date between p_from and p_to),
         max(x.delivered_at)
  from public.riders r
  join public.brands b on b.id = r.brand_id
  left join public.orders x on x.rider_id = r.id
  where public.is_admin() or r.brand_id in (select public.staff_brand_ids())
  group by r.id, r.full_name, b.name, r.status
  order by 5 desc, 2;
$$;

-- Admin overview numbers (today, IST)
create or replace function public.admin_overview()
returns jsonb language plpgsql stable security definer set search_path = public, extensions as $$
begin
  if not public.is_admin() then perform public.app_error('FORBIDDEN'); end if;
  return jsonb_build_object(
    'ordersToday', (select count(*) from public.orders where (placed_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'deliveredToday', (select count(*) from public.orders where status = 'delivered' and (delivered_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'gmvToday', (select coalesce(sum(grand_total), 0) from public.orders where status = 'delivered' and (delivered_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'activeOrders', (select count(*) from public.orders where status in ('placed', 'accepted', 'preparing', 'ready', 'picked_up')),
    'unassigned', (select count(*) from public.orders where status in ('accepted', 'preparing', 'ready') and rider_id is null),
    'refundsFailed', (select count(*) from public.refunds where status = 'failed'),
    'refundsPending', (select count(*) from public.refunds where status in ('requested', 'initiated')),
    'ridersOnline', (select count(*) from public.riders where is_online and status = 'active'),
    'outletsPending', (select count(*) from public.outlets where status = 'pending')
  );
end $$;

revoke execute on function public.my_outlets()                                  from public, anon;
revoke execute on function public.admin_cancel_order(uuid, boolean, text)       from public, anon;
revoke execute on function public.retry_refund(uuid)                            from public, anon;
revoke execute on function public.admin_update_settings(numeric, numeric, numeric, numeric, numeric, integer) from public, anon;
revoke execute on function public.settlement_report(date, date)                 from public, anon;
revoke execute on function public.rider_delivery_report(date, date)             from public, anon;
revoke execute on function public.admin_overview()                              from public, anon;
revoke execute on function public.protect_rider_fields()                        from public, anon, authenticated;
grant execute on function public.my_outlets()                                   to authenticated;
grant execute on function public.admin_cancel_order(uuid, boolean, text)        to authenticated;
grant execute on function public.retry_refund(uuid)                             to authenticated;
grant execute on function public.admin_update_settings(numeric, numeric, numeric, numeric, numeric, integer) to authenticated;
grant execute on function public.settlement_report(date, date)                  to authenticated;
grant execute on function public.rider_delivery_report(date, date)              to authenticated;
grant execute on function public.admin_overview()                               to authenticated;

-- Merchant live board also needs new rider assignments in realtime
alter publication supabase_realtime add table public.riders;
