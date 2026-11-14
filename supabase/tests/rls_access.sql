-- =====================================================================
-- Row-level-security access tests (staging, needs supabase/seed.sql).
-- Each check logs in as a seeded user, tries an action, and records PASS/FAIL.
-- Everything runs in one transaction and is rolled back — no data changes.
--
-- Run:  psql "$STAGING_DB_URL" -f supabase/tests/rls_access.sql
-- Expect every row in the final result to show ok = true.
-- =====================================================================
begin;

create temp table _r (n serial, name text, ok boolean) on commit drop;
grant all on _r to authenticated, anon;
grant usage on sequence _r_n_seq to authenticated, anon;

-- Log in as a user (null = anonymous)
create function pg_temp.login(uid uuid) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
    case when uid is null then '{"role":"anon"}' else json_build_object('sub', uid, 'role', 'authenticated')::text end, true);
  execute case when uid is null then 'set local role anon' else 'set local role authenticated' end;
end $f$;
create function pg_temp.check(name text, ok boolean) returns void language sql as
  $f$ insert into _r (name, ok) values (name, coalesce(ok, false)) $f$;
-- How many rows a query returns
create function pg_temp.cnt(q text) returns bigint language plpgsql as
  $f$ declare c bigint; begin execute 'select count(*) from (' || q || ') s' into c; return c; end $f$;
-- How many rows a write touched (0 when RLS hides them)
create function pg_temp.touched(q text) returns bigint language plpgsql as
  $f$ declare c bigint; begin execute q; get diagnostics c = row_count; return c; exception when others then return -1; end $f$;
-- True when the statement is rejected with an error
create function pg_temp.rejected(q text) returns boolean language plpgsql as
  $f$ begin execute q; return false; exception when others then return true; end $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- O1 Priya/Anna Nagar picked_up by Murugan · O2 Arun/T. Nagar delivered by Murugan · O3 Arun/Thendral placed

-- ---------- Anonymous ----------
select pg_temp.login(null);
select pg_temp.check('anon: sees no orders',  pg_temp.cnt('select 1 from public.orders') = 0);
select pg_temp.check('anon: sees no brands',  pg_temp.cnt('select 1 from public.brands') = 0);
select pg_temp.check('anon: sees no riders',  pg_temp.cnt('select 1 from public.riders') = 0);

-- ---------- Customer Priya ----------
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('customer: sees only own order (O1)', pg_temp.cnt('select 1 from public.orders') = 1
  and pg_temp.cnt($q$select 1 from public.orders where id = '00000000-0000-4000-f300-000000000001'$q$) = 1);
select pg_temp.check('customer: sees own delivery OTP', pg_temp.cnt('select 1 from public.order_otps') = 1);
select pg_temp.check('customer: sees only own address', pg_temp.cnt('select 1 from public.addresses') = 1);
select pg_temp.check('customer: sees only own payments', pg_temp.cnt('select 1 from public.payments') = 1);
select pg_temp.check('customer: browses active outlets and menu', pg_temp.cnt('select 1 from public.outlets') = 3
  and pg_temp.cnt('select 1 from public.items') = 16);
select pg_temp.check('customer: cannot see riders', pg_temp.cnt('select 1 from public.riders') = 0);
select pg_temp.check('customer: cannot change order status',
  pg_temp.touched($q$update public.orders set status = 'delivered' where id = '00000000-0000-4000-f300-000000000001'$q$) <= 0);
select pg_temp.check('customer: cannot create an order directly', pg_temp.rejected($q$
  insert into public.orders (customer_id, outlet_id, delivery_location, address_snapshot, customer_phone, item_total, grand_total)
  values ('00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001',
          'SRID=4326;POINT(80.2 13.09)', '{}', '919000000021', 1, 1)$q$));
select pg_temp.check('customer: cannot make self admin',
  pg_temp.rejected($q$update public.profiles set role = 'admin' where id = '00000000-0000-4000-a000-000000000021'$q$));
select pg_temp.check('customer: can rename self',
  pg_temp.touched($q$update public.profiles set full_name = 'Priya S' where id = '00000000-0000-4000-a000-000000000021'$q$) = 1);
select pg_temp.check('customer: cannot add address for someone else', pg_temp.rejected($q$
  insert into public.addresses (user_id, line1, city, pincode, location)
  values ('00000000-0000-4000-a000-000000000022', 'x', 'Chennai', '600017', 'SRID=4326;POINT(80.2 13.04)')$q$));
select pg_temp.check('customer: cannot read rider documents', pg_temp.cnt('select 1 from public.rider_documents') = 0);

-- ---------- Rider Murugan (Amudham) ----------
select pg_temp.login('00000000-0000-4000-a000-000000000011');
select pg_temp.check('rider: sees only active assigned order (O1, not delivered O2)',
  pg_temp.cnt('select 1 from public.orders') = 1
  and pg_temp.cnt($q$select 1 from public.orders where id = '00000000-0000-4000-f300-000000000001'$q$) = 1);
select pg_temp.check('rider: can NEVER read delivery OTP', pg_temp.cnt('select 1 from public.order_otps') = 0);
select pg_temp.check('rider: history shows delivered O2 without customer details',
  pg_temp.cnt('select 1 from public.rider_delivery_history()') = 1);
select pg_temp.check('rider: sees own record only', pg_temp.cnt('select 1 from public.riders') = 1);
select pg_temp.check('rider: sees own 2 branch mappings', pg_temp.cnt('select 1 from public.rider_outlets') = 2);
select pg_temp.check('rider: cannot change order status',
  pg_temp.touched($q$update public.orders set status = 'delivered' where id = '00000000-0000-4000-f300-000000000001'$q$) <= 0);
select pg_temp.check('rider: cannot set own status/online directly',
  pg_temp.touched($q$update public.riders set status = 'active', is_online = false where id = '00000000-0000-4000-a000-000000000011'$q$) <= 0);
select pg_temp.check('rider: cannot read own documents', pg_temp.cnt('select 1 from public.rider_documents') = 0);
select pg_temp.check('rider: can log location for active order', pg_temp.touched($q$
  insert into public.rider_location_trail (order_id, rider_id, location)
  values ('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011', 'SRID=4326;POINT(80.205 13.088)')$q$) = 1);
select pg_temp.check('rider: cannot log location for delivered order', pg_temp.rejected($q$
  insert into public.rider_location_trail (order_id, rider_id, location)
  values ('00000000-0000-4000-f300-000000000002', '00000000-0000-4000-a000-000000000011', 'SRID=4326;POINT(80.205 13.088)')$q$));

-- ---------- Rider Ravi (Thendral) ----------
select pg_temp.login('00000000-0000-4000-a000-000000000014');
select pg_temp.check('other-brand rider: sees no orders', pg_temp.cnt('select 1 from public.orders') = 0);
select pg_temp.check('other-brand rider: empty history', pg_temp.cnt('select 1 from public.rider_delivery_history()') = 0);

-- ---------- Manager Senthil (Amudham, T. Nagar only) ----------
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select pg_temp.check('manager: sees only own branch orders (O2)', pg_temp.cnt('select 1 from public.orders') = 1
  and pg_temp.cnt($q$select 1 from public.orders where id = '00000000-0000-4000-f300-000000000002'$q$) = 1);
select pg_temp.check('manager: cannot read delivery OTP', pg_temp.cnt('select 1 from public.order_otps') = 0);
select pg_temp.check('manager: can pause own branch',
  pg_temp.touched($q$update public.outlets set is_paused = true where id = '00000000-0000-4000-c000-000000000002'$q$) = 1);
select pg_temp.check('manager: cannot pause other branch',
  pg_temp.touched($q$update public.outlets set is_paused = true where id = '00000000-0000-4000-c000-000000000001'$q$) <= 0);
select pg_temp.check('manager: cannot change outlet approval status',
  pg_temp.rejected($q$update public.outlets set status = 'inactive' where id = '00000000-0000-4000-c000-000000000002'$q$));
select pg_temp.check('manager: cannot move round-robin pointer',
  pg_temp.rejected($q$update public.outlets set rr_last_rider_id = '00000000-0000-4000-a000-000000000013' where id = '00000000-0000-4000-c000-000000000002'$q$));
select pg_temp.check('manager: sees own brand riders (3)', pg_temp.cnt('select 1 from public.riders') = 3);
select pg_temp.check('manager: can read brand rider documents', pg_temp.cnt('select 1 from public.rider_documents') = 2);
select pg_temp.check('manager: cannot add rider documents (owner only)', pg_temp.rejected($q$
  insert into public.rider_documents (rider_id, doc_type, file_path)
  values ('00000000-0000-4000-a000-000000000012', 'photo', 'x/y/photo.jpg')$q$));
select pg_temp.check('manager: cannot edit menu (owner only)',
  pg_temp.touched($q$update public.items set base_price = 1 where id = '00000000-0000-4000-d200-000000000001'$q$) <= 0);

-- ---------- Owner Lakshmi (Amudham, all branches) ----------
select pg_temp.login('00000000-0000-4000-a000-000000000002');
select pg_temp.check('owner: sees all own-brand orders (O1, O2)', pg_temp.cnt('select 1 from public.orders') = 2);
select pg_temp.check('owner: cannot see other brand order (O3)',
  pg_temp.cnt($q$select 1 from public.orders where id = '00000000-0000-4000-f300-000000000003'$q$) = 0);
select pg_temp.check('owner: cannot read delivery OTP', pg_temp.cnt('select 1 from public.order_otps') = 0);
select pg_temp.check('owner: can edit own menu',
  pg_temp.touched($q$update public.items set base_price = 115 where id = '00000000-0000-4000-d200-000000000001'$q$) = 1);
select pg_temp.check('owner: cannot edit other brand menu',
  pg_temp.touched($q$update public.items set base_price = 1 where id = '00000000-0000-4000-d200-000000000011'$q$) <= 0);
select pg_temp.check('owner: can map own rider to own branch', pg_temp.touched($q$
  insert into public.rider_outlets values ('00000000-0000-4000-a000-000000000012', '00000000-0000-4000-c000-000000000002')$q$) = 1);
select pg_temp.check('owner: cannot map rider to another brand''s branch', pg_temp.rejected($q$
  insert into public.rider_outlets values ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-c000-000000000003')$q$));
select pg_temp.check('owner: can upload doc to own rider folder', pg_temp.touched($q$
  insert into storage.objects (bucket_id, name)
  values ('rider-docs', '00000000-0000-4000-b000-000000000001/00000000-0000-4000-a000-000000000012/photo-1.jpg')$q$) = 1);
select pg_temp.check('owner: cannot upload into another brand folder', pg_temp.rejected($q$
  insert into storage.objects (bucket_id, name)
  values ('rider-docs', '00000000-0000-4000-b000-000000000002/00000000-0000-4000-a000-000000000014/photo-1.jpg')$q$));
select pg_temp.check('owner: cannot upload for a rider of another brand', pg_temp.rejected($q$
  insert into storage.objects (bucket_id, name)
  values ('rider-docs', '00000000-0000-4000-b000-000000000001/00000000-0000-4000-a000-000000000014/photo-1.jpg')$q$));

-- ---------- Manager again: can read the file the owner just uploaded ----------
select pg_temp.login('00000000-0000-4000-a000-000000000003');
select pg_temp.check('manager: can read own-brand rider files',
  pg_temp.cnt($q$select 1 from storage.objects where bucket_id = 'rider-docs'$q$) = 1);
select pg_temp.check('manager: cannot upload rider files', pg_temp.rejected($q$
  insert into storage.objects (bucket_id, name)
  values ('rider-docs', '00000000-0000-4000-b000-000000000001/00000000-0000-4000-a000-000000000012/photo-2.jpg')$q$));

-- ---------- Owner Farhan (Thendral) ----------
select pg_temp.login('00000000-0000-4000-a000-000000000004');
select pg_temp.check('other owner: sees only own order (O3)', pg_temp.cnt('select 1 from public.orders') = 1);
select pg_temp.check('other owner: sees only own rider', pg_temp.cnt('select 1 from public.riders') = 1);
select pg_temp.check('other owner: cannot see Amudham rider files',
  pg_temp.cnt($q$select 1 from storage.objects where bucket_id = 'rider-docs'$q$) = 0);
select pg_temp.check('other owner: cannot see Amudham rider documents', pg_temp.cnt('select 1 from public.rider_documents') = 0);

-- ---------- Rider and customer cannot see rider files ----------
select pg_temp.login('00000000-0000-4000-a000-000000000011');
select pg_temp.check('rider: cannot see rider files', pg_temp.cnt($q$select 1 from storage.objects where bucket_id = 'rider-docs'$q$) = 0);
select pg_temp.login('00000000-0000-4000-a000-000000000021');
select pg_temp.check('customer: cannot see rider files', pg_temp.cnt($q$select 1 from storage.objects where bucket_id = 'rider-docs'$q$) = 0);

-- ---------- Admin ----------
select pg_temp.login('00000000-0000-4000-a000-000000000001');
select pg_temp.check('admin: sees all orders', pg_temp.cnt('select 1 from public.orders') = 3);
select pg_temp.check('admin: sees all riders', pg_temp.cnt('select 1 from public.riders') = 4);
select pg_temp.check('admin: can change outlet status',
  pg_temp.touched($q$update public.outlets set status = 'inactive' where id = '00000000-0000-4000-c000-000000000003'$q$) = 1);

-- ---------- Service-only functions are not callable by app users ----------
select pg_temp.login('00000000-0000-4000-a000-000000000002');
select pg_temp.check('owner: cannot call assign_next_rider directly',
  pg_temp.rejected($q$select public.assign_next_rider('00000000-0000-4000-f300-000000000001')$q$));

-- ---------- Round-robin (as service role) ----------
select pg_temp.login(null);
reset role;
-- O3 at Thendral (accepted): only Ravi is mapped → gets it (his app sent a heartbeat just now)
update public.orders set status = 'accepted' where id = '00000000-0000-4000-f300-000000000003';
update public.riders set last_seen_at = now() where id = '00000000-0000-4000-a000-000000000014';
select pg_temp.check('round-robin: assigns mapped online rider',
  public.assign_next_rider('00000000-0000-4000-f300-000000000003') = '00000000-0000-4000-a000-000000000014');
-- Ravi now busy; a second Thendral order finds nobody → NULL (merchant alerted)
insert into public.orders (id, customer_id, outlet_id, status, delivery_location, address_snapshot, customer_phone, item_total, grand_total)
values ('00000000-0000-4000-f300-000000000099', '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000003',
        'accepted', 'SRID=4326;POINT(80.237 13.04)', '{}', '919000000022', 100, 100);
select pg_temp.check('round-robin: returns NULL when no rider is free',
  public.assign_next_rider('00000000-0000-4000-f300-000000000099') is null);
select pg_temp.check('round-robin: 60-second acknowledge window',
  (select ack_deadline - assigned_at from public.delivery_assignments
   where order_id = '00000000-0000-4000-f300-000000000003' and status = 'pending_ack') = interval '60 seconds');

select n, name, ok from _r order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from _r;

rollback;
