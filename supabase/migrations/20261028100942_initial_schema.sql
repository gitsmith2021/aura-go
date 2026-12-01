-- =====================================================================
-- Food Delivery Platform — initial schema (Phase 1)
-- Restaurant-owned riders, multi-branch mapping, round-robin assignment
-- =====================================================================

create extension if not exists postgis with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.user_role as enum ('customer', 'merchant_owner', 'merchant_manager', 'rider', 'admin');
create type public.outlet_vertical as enum ('food', 'pharmacy', 'grocery');
create type public.entity_status as enum ('pending', 'active', 'inactive');
create type public.rider_status as enum ('draft', 'verified', 'active', 'suspended');
create type public.rider_doc_type as enum ('driving_licence', 'vehicle_rc', 'insurance', 'id_proof', 'photo', 'other');
create type public.order_status as enum ('placed', 'accepted', 'preparing', 'ready', 'picked_up', 'delivered', 'rejected', 'cancelled');
create type public.assignment_status as enum ('pending_ack', 'acknowledged', 'expired', 'reassigned', 'completed');
create type public.payment_status as enum ('created', 'paid', 'failed', 'refunded', 'partially_refunded');
create type public.refund_status as enum ('requested', 'processed', 'failed');

-- ---------------------------------------------------------------------
-- Profiles (one per auth user)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  role        public.user_role not null default 'customer',
  full_name   text,
  phone       text unique,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- New auth users default to customers. Riders, merchants and admins are
-- created/upgraded by Edge Functions using the service role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.profiles (id, phone, role)
  values (new.id, new.phone, 'customer')
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.addresses (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  label       text not null default 'Home',
  line1       text not null,
  line2       text,
  landmark    text,
  city        text not null,
  pincode     text not null,
  location    geography(Point, 4326) not null,
  is_default  boolean not null default false,
  created_at  timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

create table public.device_tokens (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  token       text not null,
  platform    text not null check (platform in ('android', 'ios', 'web')),
  updated_at  timestamptz not null default now(),
  primary key (user_id, token)
);

-- ---------------------------------------------------------------------
-- Merchants: brands → outlets
-- ---------------------------------------------------------------------
create table public.brands (
  id              uuid primary key default gen_random_uuid(),
  name            text not null,
  logo_url        text,
  commission_pct  numeric(5,2) not null default 15.00 check (commission_pct between 0 and 100),
  status          public.entity_status not null default 'pending',
  created_at      timestamptz not null default now()
);

create table public.outlets (
  id                  uuid primary key default gen_random_uuid(),
  brand_id            uuid not null references public.brands (id) on delete cascade,
  name                text not null,
  vertical            public.outlet_vertical not null default 'food',
  address             text not null,
  phone               text,
  location            geography(Point, 4326) not null,
  delivery_radius_m   integer not null default 5000 check (delivery_radius_m > 0),
  min_order_value     numeric(10,2) not null default 0,
  accept_timeout_s    integer not null default 180,
  is_paused           boolean not null default false,
  rr_last_rider_id    uuid,                -- round-robin pointer
  status              public.entity_status not null default 'pending',
  created_at          timestamptz not null default now()
);
create index outlets_brand_idx on public.outlets (brand_id);
create index outlets_location_idx on public.outlets using gist (location);

create table public.outlet_hours (
  outlet_id   uuid not null references public.outlets (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),  -- 0 = Sunday
  opens_at    time not null,
  closes_at   time not null,
  primary key (outlet_id, weekday, opens_at)
);

-- Merchant staff. outlet_id NULL = access to all outlets of the brand.
create table public.merchant_staff (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  brand_id    uuid not null references public.brands (id) on delete cascade,
  outlet_id   uuid references public.outlets (id) on delete cascade,
  created_at  timestamptz not null default now(),
  unique (user_id, brand_id, outlet_id)
);
create index merchant_staff_user_idx on public.merchant_staff (user_id);

-- ---------------------------------------------------------------------
-- Catalog (defined per brand, overridable per outlet)
-- ---------------------------------------------------------------------
create table public.categories (
  id          uuid primary key default gen_random_uuid(),
  brand_id    uuid not null references public.brands (id) on delete cascade,
  name        text not null,
  sort_order  integer not null default 0
);

create table public.items (
  id           uuid primary key default gen_random_uuid(),
  brand_id     uuid not null references public.brands (id) on delete cascade,
  category_id  uuid references public.categories (id) on delete set null,
  name         text not null,
  description  text,
  image_url    text,
  base_price   numeric(10,2) not null check (base_price >= 0),
  is_veg       boolean not null default true,
  is_active    boolean not null default true,
  sort_order   integer not null default 0,
  created_at   timestamptz not null default now()
);
create index items_brand_idx on public.items (brand_id);

create table public.item_variants (
  id           uuid primary key default gen_random_uuid(),
  item_id      uuid not null references public.items (id) on delete cascade,
  name         text not null,
  price_delta  numeric(10,2) not null default 0
);

create table public.addon_groups (
  id          uuid primary key default gen_random_uuid(),
  item_id     uuid not null references public.items (id) on delete cascade,
  name        text not null,
  min_select  integer not null default 0,
  max_select  integer not null default 1
);

create table public.addons (
  id        uuid primary key default gen_random_uuid(),
  group_id  uuid not null references public.addon_groups (id) on delete cascade,
  name      text not null,
  price     numeric(10,2) not null default 0
);

create table public.outlet_item_overrides (
  outlet_id  uuid not null references public.outlets (id) on delete cascade,
  item_id    uuid not null references public.items (id) on delete cascade,
  price      numeric(10,2),             -- NULL = use base_price
  in_stock   boolean not null default true,
  primary key (outlet_id, item_id)
);

-- ---------------------------------------------------------------------
-- Riders (restaurant-owned, mapped to one or more outlets of one brand)
-- ---------------------------------------------------------------------
create table public.riders (
  id                uuid primary key references public.profiles (id) on delete cascade,
  brand_id          uuid not null references public.brands (id) on delete cascade,
  full_name         text not null,
  phone             text not null unique,
  vehicle_number    text,
  status            public.rider_status not null default 'draft',
  bg_verified_by    uuid references public.profiles (id),
  bg_verified_at    timestamptz,
  bg_notes          text,
  is_online         boolean not null default false,
  last_location     geography(Point, 4326),
  last_seen_at      timestamptz,
  created_by        uuid references public.profiles (id),
  created_at        timestamptz not null default now()
);
create index riders_brand_idx on public.riders (brand_id);

create table public.rider_outlets (
  rider_id   uuid not null references public.riders (id) on delete cascade,
  outlet_id  uuid not null references public.outlets (id) on delete cascade,
  primary key (rider_id, outlet_id)
);
create index rider_outlets_outlet_idx on public.rider_outlets (outlet_id);

-- A rider may only be mapped to outlets of their own brand.
create or replace function public.check_rider_outlet_brand()
returns trigger
language plpgsql
as $$
begin
  if (select brand_id from public.outlets where id = new.outlet_id)
     is distinct from (select brand_id from public.riders where id = new.rider_id) then
    raise exception 'Rider can only be mapped to outlets of their own brand';
  end if;
  return new;
end;
$$;

create trigger rider_outlets_brand_check
  before insert or update on public.rider_outlets
  for each row execute function public.check_rider_outlet_brand();

create table public.rider_documents (
  id           uuid primary key default gen_random_uuid(),
  rider_id     uuid not null references public.riders (id) on delete cascade,
  doc_type     public.rider_doc_type not null,
  file_path    text not null,          -- path in private bucket 'rider-docs'
  uploaded_by  uuid references public.profiles (id),
  uploaded_at  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Orders
-- ---------------------------------------------------------------------
create table public.orders (
  id                  uuid primary key default gen_random_uuid(),
  order_no            bigint generated always as identity unique,
  customer_id         uuid not null references public.profiles (id),
  outlet_id           uuid not null references public.outlets (id),
  rider_id            uuid references public.riders (id),
  status              public.order_status not null default 'placed',
  delivery_location   geography(Point, 4326) not null,
  address_snapshot    jsonb not null,       -- copy of address at order time
  customer_phone      text not null,
  item_total          numeric(10,2) not null,
  delivery_fee        numeric(10,2) not null default 0,   -- goes to restaurant
  platform_fee        numeric(10,2) not null default 0,
  tax_total           numeric(10,2) not null default 0,
  grand_total         numeric(10,2) not null,
  commission_amount   numeric(10,2) not null default 0,   -- platform's cut of item_total
  notes               text,
  cancel_reason       text,
  placed_at           timestamptz not null default now(),
  accepted_at         timestamptz,
  ready_at            timestamptz,
  picked_up_at        timestamptz,
  delivered_at        timestamptz,
  closed_at           timestamptz
);
create index orders_customer_idx on public.orders (customer_id, placed_at desc);
create index orders_outlet_idx on public.orders (outlet_id, placed_at desc);
create index orders_rider_idx on public.orders (rider_id) where rider_id is not null;
create index orders_active_idx on public.orders (status)
  where status in ('placed', 'accepted', 'preparing', 'ready', 'picked_up');

-- Delivery OTP kept in its own table so riders (who can read orders) never see it.
-- The customer reads it; the rider submits it to the complete-delivery Edge Function.
create table public.order_otps (
  order_id      uuid primary key references public.orders (id) on delete cascade,
  delivery_otp  text not null default lpad((floor(random() * 10000))::int::text, 4, '0')
);

create or replace function public.create_order_otp()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  insert into public.order_otps (order_id) values (new.id);
  return new;
end;
$$;

create trigger orders_create_otp
  after insert on public.orders
  for each row execute function public.create_order_otp();

create table public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  item_id       uuid references public.items (id) on delete set null,
  name          text not null,          -- snapshot
  variant_name  text,
  addons        jsonb not null default '[]'::jsonb,
  unit_price    numeric(10,2) not null,
  quantity      integer not null check (quantity > 0),
  line_total    numeric(10,2) not null
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_status_events (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders (id) on delete cascade,
  from_status  public.order_status,
  to_status    public.order_status not null,
  actor_id     uuid references public.profiles (id),
  note         text,
  created_at   timestamptz not null default now()
);
create index order_status_events_order_idx on public.order_status_events (order_id, created_at);

create table public.delivery_assignments (
  id               uuid primary key default gen_random_uuid(),
  order_id         uuid not null references public.orders (id) on delete cascade,
  rider_id         uuid not null references public.riders (id),
  status           public.assignment_status not null default 'pending_ack',
  assigned_by      uuid references public.profiles (id),   -- NULL = round-robin
  assigned_at      timestamptz not null default now(),
  ack_deadline     timestamptz not null,
  acknowledged_at  timestamptz
);
create index delivery_assignments_order_idx on public.delivery_assignments (order_id);
create index delivery_assignments_pending_idx on public.delivery_assignments (ack_deadline)
  where status = 'pending_ack';

create table public.rider_location_trail (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references public.orders (id) on delete cascade,
  rider_id     uuid not null references public.riders (id),
  location     geography(Point, 4326) not null,
  recorded_at  timestamptz not null default now()
);
create index rider_location_trail_order_idx on public.rider_location_trail (order_id, recorded_at);

-- ---------------------------------------------------------------------
-- Payments
-- ---------------------------------------------------------------------
create table public.payments (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders (id) on delete cascade,
  razorpay_order_id     text not null unique,
  razorpay_payment_id   text unique,
  amount                numeric(10,2) not null,
  status                public.payment_status not null default 'created',
  raw_webhook           jsonb,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create table public.refunds (
  id                  uuid primary key default gen_random_uuid(),
  payment_id          uuid not null references public.payments (id) on delete cascade,
  amount              numeric(10,2) not null check (amount > 0),
  razorpay_refund_id  text unique,
  status              public.refund_status not null default 'requested',
  reason              text,
  created_by          uuid references public.profiles (id),
  created_at          timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Platform settings (fee slabs, platform fee, tax rate, etc.)
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key         text primary key,
  value       jsonb not null,
  updated_at  timestamptz not null default now()
);

insert into public.platform_settings (key, value) values
  ('delivery_fee', '{"base_km": 3, "base_fee": 30, "per_km": 8}'::jsonb),
  ('platform_fee', '{"amount": 5}'::jsonb),
  ('tax',          '{"food_gst_pct": 5}'::jsonb),
  ('assignment',   '{"ack_timeout_s": 60}'::jsonb);

-- =====================================================================
-- Helper functions for RLS (security definer, stable)
-- =====================================================================
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin' and is_active);
$$;

-- Outlets the current merchant user can manage
create or replace function public.staff_outlet_ids()
returns setof uuid
language sql stable security definer set search_path = public, extensions
as $$
  select o.id
  from public.outlets o
  join public.merchant_staff s on s.brand_id = o.brand_id
  where s.user_id = auth.uid()
    and (s.outlet_id is null or s.outlet_id = o.id);
$$;

-- Brands the current merchant user belongs to
create or replace function public.staff_brand_ids()
returns setof uuid
language sql stable security definer set search_path = public, extensions
as $$
  select distinct brand_id from public.merchant_staff where user_id = auth.uid();
$$;

-- Brand owners (outlet_id NULL) — can manage riders and the catalog
create or replace function public.owner_brand_ids()
returns setof uuid
language sql stable security definer set search_path = public, extensions
as $$
  select brand_id from public.merchant_staff where user_id = auth.uid() and outlet_id is null;
$$;

create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and (
        o.customer_id = auth.uid()
        or o.rider_id = auth.uid()
        or o.outlet_id in (select public.staff_outlet_ids())
        or public.is_admin()
      )
  );
$$;

-- =====================================================================
-- Round-robin rider assignment
-- Called by the order-transition Edge Function when an order is accepted,
-- and by the expiry job when an assignment times out.
-- Returns the assigned rider id, or NULL if no rider is free
-- (caller must then alert the merchant).
-- =====================================================================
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

-- Expire unacknowledged assignments and move to the next rider.
-- Schedule with pg_cron (e.g. every 30 seconds) or call from an Edge Function.
-- Returns the order ids that could not be reassigned (merchant must be alerted).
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
    select id, order_id from public.delivery_assignments
    where status = 'pending_ack' and ack_deadline < now()
    for update skip locked
  loop
    update public.delivery_assignments set status = 'expired' where id = v_assignment.id;
    if public.assign_next_rider(v_assignment.order_id) is null then
      return next v_assignment.order_id;
    end if;
  end loop;
  return;
end;
$$;

-- Only the service role (Edge Functions) may run assignment functions.
revoke execute on function public.assign_next_rider(uuid) from public, anon, authenticated;
revoke execute on function public.expire_stale_assignments() from public, anon, authenticated;

-- =====================================================================
-- Row Level Security
-- Writes to orders, payments, refunds, assignments and status events go
-- through Edge Functions (service role) or security-definer RPCs only,
-- so those tables get read policies but no client write policies.
-- =====================================================================
alter table public.profiles               enable row level security;
alter table public.addresses              enable row level security;
alter table public.device_tokens          enable row level security;
alter table public.brands                 enable row level security;
alter table public.outlets                enable row level security;
alter table public.outlet_hours           enable row level security;
alter table public.merchant_staff         enable row level security;
alter table public.categories             enable row level security;
alter table public.items                  enable row level security;
alter table public.item_variants          enable row level security;
alter table public.addon_groups           enable row level security;
alter table public.addons                 enable row level security;
alter table public.outlet_item_overrides  enable row level security;
alter table public.riders                 enable row level security;
alter table public.rider_outlets          enable row level security;
alter table public.rider_documents        enable row level security;
alter table public.orders                 enable row level security;
alter table public.order_otps             enable row level security;
alter table public.order_items            enable row level security;
alter table public.order_status_events    enable row level security;
alter table public.delivery_assignments   enable row level security;
alter table public.rider_location_trail   enable row level security;
alter table public.payments               enable row level security;
alter table public.refunds                enable row level security;
alter table public.platform_settings      enable row level security;

-- Profiles
create policy profiles_select on public.profiles for select
  using (id = auth.uid() or public.is_admin());
create policy profiles_update_self on public.profiles for update
  using (id = auth.uid()) with check (id = auth.uid());

-- Users may edit their own name, but never their role or active flag.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if (new.role is distinct from old.role or new.is_active is distinct from old.is_active)
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'Only an admin can change role or active status';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_protect_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();
create policy profiles_admin_all on public.profiles for all
  using (public.is_admin()) with check (public.is_admin());

-- Addresses & device tokens: owner only
create policy addresses_own on public.addresses for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy device_tokens_own on public.device_tokens for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Public catalog read (active only); staff and admin see everything of theirs
create policy brands_read on public.brands for select
  using (status = 'active' or id in (select public.staff_brand_ids()) or public.is_admin());
create policy brands_admin_write on public.brands for all
  using (public.is_admin()) with check (public.is_admin());

create policy outlets_read on public.outlets for select
  using (status = 'active' or id in (select public.staff_outlet_ids()) or public.is_admin());
create policy outlets_staff_update on public.outlets for update
  using (id in (select public.staff_outlet_ids())) with check (id in (select public.staff_outlet_ids()));
create policy outlets_admin_write on public.outlets for all
  using (public.is_admin()) with check (public.is_admin());

create policy outlet_hours_read on public.outlet_hours for select using (true);
create policy outlet_hours_staff_write on public.outlet_hours for all
  using (outlet_id in (select public.staff_outlet_ids()) or public.is_admin())
  with check (outlet_id in (select public.staff_outlet_ids()) or public.is_admin());

create policy merchant_staff_read on public.merchant_staff for select
  using (user_id = auth.uid() or brand_id in (select public.owner_brand_ids()) or public.is_admin());
create policy merchant_staff_admin_write on public.merchant_staff for all
  using (public.is_admin()) with check (public.is_admin());

create policy categories_read on public.categories for select using (true);
create policy categories_write on public.categories for all
  using (brand_id in (select public.owner_brand_ids()) or public.is_admin())
  with check (brand_id in (select public.owner_brand_ids()) or public.is_admin());

create policy items_read on public.items for select
  using (is_active or brand_id in (select public.staff_brand_ids()) or public.is_admin());
create policy items_write on public.items for all
  using (brand_id in (select public.owner_brand_ids()) or public.is_admin())
  with check (brand_id in (select public.owner_brand_ids()) or public.is_admin());

create policy item_variants_read on public.item_variants for select using (true);
create policy item_variants_write on public.item_variants for all
  using (exists (select 1 from public.items i where i.id = item_id
                 and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.items i where i.id = item_id
                 and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

create policy addon_groups_read on public.addon_groups for select using (true);
create policy addon_groups_write on public.addon_groups for all
  using (exists (select 1 from public.items i where i.id = item_id
                 and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.items i where i.id = item_id
                 and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

create policy addons_read on public.addons for select using (true);
create policy addons_write on public.addons for all
  using (exists (select 1 from public.addon_groups g join public.items i on i.id = g.item_id
                 where g.id = group_id
                   and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.addon_groups g join public.items i on i.id = g.item_id
                 where g.id = group_id
                   and (i.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

create policy overrides_read on public.outlet_item_overrides for select using (true);
create policy overrides_staff_write on public.outlet_item_overrides for all
  using (outlet_id in (select public.staff_outlet_ids()) or public.is_admin())
  with check (outlet_id in (select public.staff_outlet_ids()) or public.is_admin());

-- Riders: the rider, their brand's staff, admin.
-- Creating a rider (auth user + profile) is done by an Edge Function;
-- staff can then update details, status and mappings.
create policy riders_read on public.riders for select
  using (id = auth.uid() or brand_id in (select public.staff_brand_ids()) or public.is_admin());
create policy riders_staff_update on public.riders for update
  using (brand_id in (select public.owner_brand_ids()) or public.is_admin())
  with check (brand_id in (select public.owner_brand_ids()) or public.is_admin());
-- Riders toggle their own online status through the set_rider_online() RPC (Stage 2), not direct updates.

create policy rider_outlets_read on public.rider_outlets for select
  using (rider_id = auth.uid()
         or outlet_id in (select public.staff_outlet_ids())
         or public.is_admin());
create policy rider_outlets_write on public.rider_outlets for all
  using (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

create policy rider_documents_rw on public.rider_documents for all
  using (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

-- Orders and related: read-only for clients
create policy orders_read on public.orders for select
  using (public.can_view_order(id));
create policy order_otps_customer_read on public.order_otps for select
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy order_items_read on public.order_items for select
  using (public.can_view_order(order_id));
create policy order_status_events_read on public.order_status_events for select
  using (public.can_view_order(order_id));
create policy delivery_assignments_read on public.delivery_assignments for select
  using (rider_id = auth.uid()
         or exists (select 1 from public.orders o where o.id = order_id
                    and (o.outlet_id in (select public.staff_outlet_ids()) or public.is_admin())));

create policy rider_location_trail_read on public.rider_location_trail for select
  using (public.can_view_order(order_id));
create policy rider_location_trail_insert on public.rider_location_trail for insert
  with check (rider_id = auth.uid()
              and exists (select 1 from public.orders o where o.id = order_id
                          and o.rider_id = auth.uid() and o.status in ('ready', 'picked_up')));

create policy payments_read on public.payments for select
  using (exists (select 1 from public.orders o where o.id = order_id
                 and (o.customer_id = auth.uid()
                      or o.outlet_id in (select public.staff_outlet_ids())
                      or public.is_admin())));
create policy refunds_read on public.refunds for select
  using (exists (select 1 from public.payments p join public.orders o on o.id = p.order_id
                 where p.id = payment_id
                   and (o.customer_id = auth.uid() or public.is_admin())));

create policy platform_settings_read on public.platform_settings for select using (true);
create policy platform_settings_admin_write on public.platform_settings for all
  using (public.is_admin()) with check (public.is_admin());

-- =====================================================================
-- Realtime: merchant screens and customer status updates
-- =====================================================================
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.delivery_assignments;
