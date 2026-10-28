-- Fix: the outlet field guard blocked assign_next_rider() moving the round-robin
-- pointer when a merchant accepted an order. Run the guard as the caller (invoker)
-- so it only stops direct edits from the apps (role `authenticated`), not
-- trusted database functions running as their owner.
create or replace function public.protect_outlet_fields()
returns trigger
language plpgsql
security invoker
set search_path = public, extensions
as $$
begin
  if current_user = 'authenticated' and not public.is_admin() and (
       new.status is distinct from old.status
    or new.brand_id is distinct from old.brand_id
    or new.rr_last_rider_id is distinct from old.rr_last_rider_id
  ) then
    raise exception 'Only an admin can change outlet status, brand or assignment pointer';
  end if;
  return new;
end;
$$;
