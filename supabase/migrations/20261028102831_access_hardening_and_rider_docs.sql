-- Stage 1: access hardening + private rider-docs bucket.

-- ---------------------------------------------------------------------
-- 1. Policies apply to signed-in users only. Anonymous requests see nothing
--    (the apps require phone login before any data access).
-- ---------------------------------------------------------------------
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' loop
    execute format('alter policy %I on public.%I to authenticated', p.policyname, p.tablename);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 2. Riders see an order (and the customer's address/phone) only while it is
--    assigned to them and still active. Delivered history goes through
--    rider_delivery_history(), which returns no customer details.
-- ---------------------------------------------------------------------
create or replace function public.can_view_order(p_order_id uuid)
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order_id
      and (
        o.customer_id = auth.uid()
        or (o.rider_id = auth.uid() and o.status in ('accepted', 'preparing', 'ready', 'picked_up'))
        or o.outlet_id in (select public.staff_outlet_ids())
        or public.is_admin()
      )
  );
$$;

create or replace function public.rider_delivery_history(p_limit integer default 50)
returns table (order_id uuid, order_no bigint, outlet_name text, status public.order_status,
               picked_up_at timestamptz, delivered_at timestamptz)
language sql stable security definer set search_path = public, extensions
as $$
  select o.id, o.order_no, ot.name, o.status, o.picked_up_at, o.delivered_at
  from public.orders o
  join public.outlets ot on ot.id = o.outlet_id
  where o.rider_id = auth.uid()
    and o.status in ('delivered', 'cancelled')
  order by coalesce(o.delivered_at, o.closed_at, o.placed_at) desc
  limit least(greatest(p_limit, 1), 200);
$$;
revoke execute on function public.rider_delivery_history(integer) from public, anon;
grant  execute on function public.rider_delivery_history(integer) to authenticated;

-- ---------------------------------------------------------------------
-- 3. Merchant staff may edit operational outlet fields (paused, hours, radius…)
--    but not approval status, brand, or the round-robin pointer.
-- ---------------------------------------------------------------------
create or replace function public.protect_outlet_fields()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if auth.uid() is not null and not public.is_admin() and (
       new.status is distinct from old.status
    or new.brand_id is distinct from old.brand_id
    or new.rr_last_rider_id is distinct from old.rr_last_rider_id
  ) then
    raise exception 'Only an admin can change outlet status, brand or assignment pointer';
  end if;
  return new;
end;
$$;
revoke execute on function public.protect_outlet_fields() from public, anon, authenticated;

create trigger outlets_protect_fields
  before update on public.outlets
  for each row execute function public.protect_outlet_fields();

-- ---------------------------------------------------------------------
-- 4. Rider document records: all of the brand's staff can read; owners and admins write.
-- ---------------------------------------------------------------------
drop policy rider_documents_rw on public.rider_documents;
create policy rider_documents_read on public.rider_documents for select to authenticated
  using (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.staff_brand_ids()) or public.is_admin())));
create policy rider_documents_write on public.rider_documents for all to authenticated
  using (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())))
  with check (exists (select 1 from public.riders r where r.id = rider_id
                 and (r.brand_id in (select public.owner_brand_ids()) or public.is_admin())));

-- ---------------------------------------------------------------------
-- 5. Private Storage bucket for rider documents.
--    Object path: {brand_id}/{rider_id}/{doc_type}-{timestamp}.{ext}
--    Apps read files through short-lived signed URLs only.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rider-docs', 'rider-docs', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy rider_docs_read on storage.objects for select to authenticated
  using (bucket_id = 'rider-docs'
         and ((storage.foldername(name))[1] in (select b::text from public.staff_brand_ids() b)
              or public.is_admin()));

create policy rider_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'rider-docs'
              and (public.is_admin()
                   or ((storage.foldername(name))[1] in (select b::text from public.owner_brand_ids() b)
                       and exists (select 1 from public.riders r
                                   where r.id::text = (storage.foldername(name))[2]
                                     and r.brand_id::text = (storage.foldername(name))[1]))));

create policy rider_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'rider-docs'
         and ((storage.foldername(name))[1] in (select b::text from public.owner_brand_ids() b)
              or public.is_admin()))
  with check (bucket_id = 'rider-docs'
         and ((storage.foldername(name))[1] in (select b::text from public.owner_brand_ids() b)
              or public.is_admin()));

create policy rider_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'rider-docs'
         and ((storage.foldername(name))[1] in (select b::text from public.owner_brand_ids() b)
              or public.is_admin()));
