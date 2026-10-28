-- Security advisor fixes for the initial schema.

-- 1. Pin search_path on the rider/brand trigger function.
alter function public.check_rider_outlet_brand() set search_path = public, extensions;

-- 2. Trigger-only functions must not be callable over the API (triggers still fire).
revoke execute on function public.handle_new_user()          from public, anon, authenticated;
revoke execute on function public.create_order_otp()         from public, anon, authenticated;
revoke execute on function public.protect_profile_fields()   from public, anon, authenticated;
revoke execute on function public.check_rider_outlet_brand() from public, anon, authenticated;

-- 3. RLS helpers: signed-in users need EXECUTE because policies call them.
--    They only ever answer questions about auth.uid(), so exposure is intentional.
--    The apps require login before any data access, so anon gets nothing.
revoke execute on function public.is_admin()               from public, anon;
revoke execute on function public.staff_outlet_ids()       from public, anon;
revoke execute on function public.staff_brand_ids()        from public, anon;
revoke execute on function public.owner_brand_ids()        from public, anon;
revoke execute on function public.can_view_order(uuid)     from public, anon;
grant  execute on function public.is_admin()               to authenticated;
grant  execute on function public.staff_outlet_ids()       to authenticated;
grant  execute on function public.staff_brand_ids()        to authenticated;
grant  execute on function public.owner_brand_ids()        to authenticated;
grant  execute on function public.can_view_order(uuid)     to authenticated;
