-- =====================================================================
-- Private Realtime channels for the remaining live screens, so the project can
-- turn off "Allow public access" (Realtime → Settings).
--
--   checkout:{checkout_id}  customer app, payment screen  → that checkout's customer
--   rider:{rider_id}        rider app, assignment updates → that rider
--   board:{outlet_id}       merchant orders board         → that outlet's staff, admin
--
-- These channels only carry Postgres Changes, which table RLS still filters.
-- The policy below decides who may JOIN the private channel at all.
-- order:{order_id} keeps its own policies (rider_app migration).
-- =====================================================================

create or replace function public.can_listen_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = public, extensions as $$
declare
  v_kind text := split_part(p_topic, ':', 1);
  v_raw  text := substr(p_topic, length(split_part(p_topic, ':', 1)) + 2);
  v_id   uuid;
begin
  if auth.uid() is null
     or v_raw !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  v_id := v_raw::uuid;

  if v_kind = 'checkout' then
    return exists (select 1 from public.checkouts c where c.id = v_id and c.customer_id = auth.uid());
  elsif v_kind = 'rider' then
    return v_id = auth.uid() and exists (select 1 from public.riders r where r.id = v_id);
  elsif v_kind = 'board' then
    return public.is_admin() or public.actor_manages_outlet(auth.uid(), v_id);
  end if;
  return false;
end $$;

revoke execute on function public.can_listen_topic(text) from public, anon;
grant  execute on function public.can_listen_topic(text) to authenticated;

create policy app_channel_listen on realtime.messages for select to authenticated
  using (public.can_listen_topic((select realtime.topic())));
