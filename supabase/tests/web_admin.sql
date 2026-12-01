-- =====================================================================
-- Web app (admin + merchant) RPC tests. Staging + seed. Rolled back.
--   psql "$STAGING_DB_URL" -f supabase/tests/web_admin.sql   → every row ok = t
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

-- ---------- Merchant ----------
select pg_temp.login('00000000-0000-4000-a000-000000000003');   -- T. Nagar manager
select pg_temp.check('my_outlets: manager sees only T. Nagar',
  pg_temp.val('select string_agg(outlet_name, '','') from public.my_outlets()') = 'Amudham — T. Nagar',
  pg_temp.val('select string_agg(outlet_name, '','') from public.my_outlets()'));
select pg_temp.check('my_outlets: manager is not owner', pg_temp.val('select bool_or(is_owner)::text from public.my_outlets()') = 'false');
select pg_temp.check('manager can edit own branch hours',
  pg_temp.err($q$insert into public.outlet_hours values ('00000000-0000-4000-c000-000000000002', 0, '05:00', '06:00')$q$) is null);
select pg_temp.check('manager cannot edit other branch hours',
  pg_temp.err($q$insert into public.outlet_hours values ('00000000-0000-4000-c000-000000000001', 0, '05:00', '06:00')$q$) is not null);
select pg_temp.check('manager cannot use admin reports', pg_temp.err($q$select * from public.settlement_report('2026-01-01', '2026-12-31')$q$) = 'FORBIDDEN');
select pg_temp.check('manager cannot list admin outlets', pg_temp.err('select * from public.admin_outlets()') = 'FORBIDDEN');
select pg_temp.check('manager rider report covers own brand only (3 Amudham riders)',
  pg_temp.val($q$select count(*) from public.rider_delivery_report('2026-01-01', '2026-12-31')$q$) = '3');

select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- Amudham owner
select pg_temp.check('my_outlets: owner sees both Amudham branches', pg_temp.val('select count(*) from public.my_outlets()') = '2');
select pg_temp.check('owner cannot change rider status directly (must use rider-admin)',
  pg_temp.err($q$update public.riders set status = 'active' where id = '00000000-0000-4000-a000-000000000013'$q$) is not null);
select pg_temp.check('owner can still fix rider vehicle number',
  pg_temp.err($q$update public.riders set vehicle_number = 'TN 09 ZZ 0001' where id = '00000000-0000-4000-a000-000000000013'$q$) is null);
select pg_temp.check('owner can upload a dish photo to own brand folder',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('public-media', 'brands/00000000-0000-4000-b000-000000000001/items/x.jpg')$q$) is null);
select pg_temp.check('owner cannot upload into another brand folder',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('public-media', 'brands/00000000-0000-4000-b000-000000000002/items/x.jpg')$q$) is not null);
select pg_temp.check('owner cannot upload banners',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('public-media', 'banners/x.jpg')$q$) is not null);
select pg_temp.check('owner cannot create banners',
  pg_temp.err($q$insert into public.banners (title) values ('Hack')$q$) is not null);
select pg_temp.check('owner cannot cancel accepted orders (admin only)',
  pg_temp.err($q$select public.admin_cancel_order('00000000-0000-4000-f300-000000000001', true, 'test')$q$) = 'FORBIDDEN');

-- ---------- Customer ----------
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('customer has no merchant outlets', pg_temp.val('select count(*) from public.my_outlets()') = '0');
select pg_temp.check('customer cannot change settings',
  pg_temp.err('select public.admin_update_settings(3, 30, 8, 5, 5, 60)') = 'FORBIDDEN');

-- ---------- Admin ----------
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('admin_outlets: readable coordinates',
  pg_temp.val($q$select round(lat::numeric, 4) || ',' || round(lng::numeric, 4) from public.admin_outlets() where name = 'Amudham — Anna Nagar'$q$) = '13.0850,80.2101',
  pg_temp.val($q$select lat || ',' || lng from public.admin_outlets() where name = 'Amudham — Anna Nagar'$q$));
select pg_temp.check('admin_save_outlet: creates a branch from lat/lng',
  pg_temp.err($q$select public.admin_save_outlet(null, '00000000-0000-4000-b000-000000000002',
     'Thendral — Adyar', 'LB Road, Adyar', '', 13.0012, 80.2565, 5000, 150, 180, 'pending')$q$) is null);
select pg_temp.check('admin_save_outlet: exactly one new pending branch',
  pg_temp.val($q$select count(*) || '/' || min(status::text) from public.outlets where name = 'Thendral — Adyar'$q$) = '1/pending');
select pg_temp.check('admin_save_outlet: rejects a location outside India',
  pg_temp.err($q$select public.admin_save_outlet(null, '00000000-0000-4000-b000-000000000002', 'X', 'Y', '', 51.5, -0.1, 5000, 0, 180, 'pending')$q$) = 'INVALID_INPUT');
select pg_temp.check('admin can approve (status change allowed for admin)',
  pg_temp.err($q$update public.outlets set status = 'active' where name = 'Thendral — Adyar'$q$) is null);
select pg_temp.check('admin_update_settings: rejects GST over 28%',
  pg_temp.err('select public.admin_update_settings(3, 30, 8, 5, 40, 60)') = 'INVALID_INPUT');
select pg_temp.check('admin_update_settings: saves', pg_temp.err('select public.admin_update_settings(2, 25, 10, 4, 5, 90)') is null);
select pg_temp.check('pricing reads the new fee (3.5 km → 25 + 2×10 = 45)', public.delivery_fee_for(3500) = 45, public.delivery_fee_for(3500)::text);
select pg_temp.check('admin_overview returns numbers', pg_temp.val($q$select (public.admin_overview()->>'activeOrders')::int >= 0$q$) = 'true');
select pg_temp.check('settlement: delivered T. Nagar order pays 170 + 30 − 25.50 = 174.50',
  pg_temp.val($q$select restaurant_payout from public.settlement_report(((now() - interval '2 days') at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date)
     where outlet_name = 'Amudham — T. Nagar'$q$)::numeric = 174.50,
  pg_temp.val($q$select restaurant_payout || ' / orders ' || orders from public.settlement_report(((now() - interval '2 days') at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date)
     where outlet_name = 'Amudham — T. Nagar'$q$));
select pg_temp.check('rider report: Murugan has 1 delivery',
  pg_temp.val($q$select deliveries from public.rider_delivery_report(((now() - interval '2 days') at time zone 'Asia/Kolkata')::date, (now() at time zone 'Asia/Kolkata')::date)
     where rider_name = 'Murugan'$q$) = '1');
-- Put delivered seed order O2 back to accepted (as the database owner) to test admin cancellation
reset role;
update public.orders set status = 'accepted', delivered_at = null, closed_at = null where id = '00000000-0000-4000-f300-000000000002';
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('admin_cancel_order: needs a reason',
  pg_temp.err($q$select public.admin_cancel_order('00000000-0000-4000-f300-000000000002', true, ' ')$q$) = 'INVALID_INPUT');
select pg_temp.check('admin_cancel_order: cancels + queues full refund',
  (public.admin_cancel_order('00000000-0000-4000-f300-000000000002', true, 'Restaurant closed early')->>'refundQueued')::boolean
  and pg_temp.val($q$select status from public.orders where id = '00000000-0000-4000-f300-000000000002'$q$) = 'cancelled');
select pg_temp.check('retry_refund: only failed refunds',
  pg_temp.err($q$select public.retry_refund((select r.id from public.refunds r join public.payments p on p.id = r.payment_id
     where p.order_id = '00000000-0000-4000-f300-000000000002'))$q$) = 'INVALID_INPUT');
reset role;
update public.refunds set status = 'failed' where payment_id = '00000000-0000-4000-f600-000000000002';
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('retry_refund: failed → requested',
  pg_temp.err($q$select public.retry_refund((select id from public.refunds where payment_id = '00000000-0000-4000-f600-000000000002'))$q$) is null
  and pg_temp.val($q$select status from public.refunds where payment_id = '00000000-0000-4000-f600-000000000002'$q$) = 'requested');
select pg_temp.check('admin can create a banner', pg_temp.err($q$insert into public.banners (title, link_type) values ('Diwali specials', 'none')$q$) is null);
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('customer sees active banners',
  pg_temp.val($q$select count(*) from public.banners where title = 'Diwali specials'$q$) = '1');
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('admin can upload banner images',
  pg_temp.err($q$insert into storage.objects (bucket_id, name) values ('public-media', 'banners/test.jpg')$q$) is null);

select n, name, ok, got from _r order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from _r;
rollback;
