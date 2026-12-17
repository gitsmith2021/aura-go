-- =====================================================================
-- Private Realtime channels: checkout:{id}, rider:{id}, board:{outlet_id}.
-- Staging + supabase/seed.sql. One transaction, rolled back.
--   psql "$STAGING_DB_URL" -f supabase/tests/private_channels.sql   → every row ok = t
-- =====================================================================
begin;

create temp table _r (n serial, name text, ok boolean) on commit drop;
grant all on _r to authenticated, anon;
grant usage on sequence _r_n_seq to authenticated, anon;

create function pg_temp.login(uid uuid) returns void language plpgsql as $f$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims',
    case when uid is null then '' else json_build_object('sub', uid, 'role', 'authenticated')::text end, true);
  if uid is not null then execute 'set local role authenticated'; end if;
end $f$;
create function pg_temp.check(name text, ok boolean) returns void language sql as
  $f$ insert into _r (name, ok) values (name, coalesce(ok, false)) $f$;
grant execute on all functions in schema pg_temp to authenticated, anon;

-- A checkout for Priya (…21) at Amudham T. Nagar
select pg_temp.login(null);
insert into public.checkouts (id, customer_id, outlet_id, address_id, lines, item_total, delivery_fee,
                              platform_fee, tax_total, grand_total, commission_amount, distance_m)
values ('00000000-0000-4000-f900-000000000001', '00000000-0000-4000-a000-000000000021',
        '00000000-0000-4000-c000-000000000002', '00000000-0000-4000-f200-000000000001',
        '[]', 100, 25, 5, 5, 135, 10, 1000);

-- ===================== checkout:{id} =====================
select pg_temp.login('00000000-0000-4000-a000-000000000021');   -- Priya
select pg_temp.check('checkout: its customer can join',
  public.can_listen_topic('checkout:00000000-0000-4000-f900-000000000001'));
select pg_temp.login('00000000-0000-4000-a000-000000000022');   -- Arun
select pg_temp.check('checkout: another customer cannot join',
  not public.can_listen_topic('checkout:00000000-0000-4000-f900-000000000001'));
select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- Amudham owner
select pg_temp.check('checkout: restaurant staff cannot join',
  not public.can_listen_topic('checkout:00000000-0000-4000-f900-000000000001'));

-- ===================== rider:{id} =====================
select pg_temp.login('00000000-0000-4000-a000-000000000012');   -- Karthik
select pg_temp.check('rider: a rider can join their own channel',
  public.can_listen_topic('rider:00000000-0000-4000-a000-000000000012'));
select pg_temp.check('rider: not another rider''s channel',
  not public.can_listen_topic('rider:00000000-0000-4000-a000-000000000011'));
select pg_temp.login('00000000-0000-4000-a000-000000000021');   -- Priya
select pg_temp.check('rider: a customer cannot use a rider channel, even their own id',
  not public.can_listen_topic('rider:00000000-0000-4000-a000-000000000021'));

-- ===================== board:{outlet_id} =====================
select pg_temp.login('00000000-0000-4000-a000-000000000002');   -- Amudham owner (all branches)
select pg_temp.check('board: owner can join each of their branches',
  public.can_listen_topic('board:00000000-0000-4000-c000-000000000001')
  and public.can_listen_topic('board:00000000-0000-4000-c000-000000000002'));
select pg_temp.check('board: owner cannot join another brand''s branch',
  not public.can_listen_topic('board:00000000-0000-4000-c000-000000000003'));
select pg_temp.login('00000000-0000-4000-a000-000000000003');   -- Amudham manager, T. Nagar only
select pg_temp.check('board: manager can join their branch only',
  public.can_listen_topic('board:00000000-0000-4000-c000-000000000002')
  and not public.can_listen_topic('board:00000000-0000-4000-c000-000000000001'));
select pg_temp.login('00000000-0000-4000-a000-000000000012');   -- Karthik, rider
select pg_temp.check('board: a rider cannot join',
  not public.can_listen_topic('board:00000000-0000-4000-c000-000000000001'));
select pg_temp.login('00000000-0000-4000-a000-000000000001');   -- admin
select pg_temp.check('board: admin can join any branch',
  public.can_listen_topic('board:00000000-0000-4000-c000-000000000003'));

-- ===================== everything else =====================
select pg_temp.check('unknown or malformed topics are refused',
  not public.can_listen_topic('room:00000000-0000-4000-c000-000000000001')
  and not public.can_listen_topic('board:not-a-uuid')
  and not public.can_listen_topic('board:')
  and not public.can_listen_topic('checkout'));
select pg_temp.login(null);
select pg_temp.check('signed out: nothing',
  not public.can_listen_topic('board:00000000-0000-4000-c000-000000000001'));
select pg_temp.check('policy exists on realtime.messages',
  exists (select 1 from pg_policy where polrelid = 'realtime.messages'::regclass and polname = 'app_channel_listen'));

select n, name, ok from _r order by n;
select count(*) filter (where ok) as passed, count(*) filter (where not ok) as failed from _r;

rollback;
