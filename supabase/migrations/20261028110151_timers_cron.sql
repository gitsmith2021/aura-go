-- Every 30 seconds: run order timers (assignment expiry, merchant accept-timeout,
-- checkout expiry). If refunds are queued, ping the refund-worker Edge Function.
-- Needs two Vault secrets per environment (set once, never committed):
--   select vault.create_secret('https://<ref>.supabase.co', 'project_url');
--   select vault.create_secret('<same value as the CRON_SECRET function secret>', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create or replace function public.cron_tick()
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_res jsonb; v_url text; v_secret text;
begin
  v_res := public.run_order_timers_svc();
  if (v_res->>'refundsWaiting')::int > 0 then
    select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'cron_secret';
    if v_url is not null and v_secret is not null then
      perform net.http_post(
        url     := v_url || '/functions/v1/refund-worker',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_secret),
        body    := '{}'::jsonb,
        timeout_milliseconds := 10000);
    end if;
  end if;
  return v_res;
end $$;
revoke execute on function public.cron_tick() from public, anon, authenticated;

select cron.unschedule('aurago-order-timers') where exists (select 1 from cron.job where jobname = 'aurago-order-timers');
select cron.schedule('aurago-order-timers', '30 seconds', 'select public.cron_tick()');
