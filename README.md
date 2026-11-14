# Aura Go — food delivery platform (Phase 1)

Monorepo for CS Bio Plants' delivery marketplace. **Read `CLAUDE.md` first** — it holds the architecture, business rules and conventions. Screen spec: `docs/design/screens.md`.

| Path | What |
|---|---|
| `apps/customer` | Expo (React Native) customer app — Android |
| `apps/rider` | Expo rider app — Android |
| `apps/web` | Next.js admin + merchant console |
| `packages/shared` | Design tokens, i18n strings, env schema, Supabase client factory, DB types |
| `supabase/` | Migrations, Edge Functions, seed, CLI config |

## First-time setup (Windows, PowerShell)

```powershell
corepack enable            # gives you pnpm (Node 20+ required)
pnpm install
```

Env files (not committed — ask Smith for values, or copy from `.env.example` in each app):
`apps/web/.env.local`, `apps/customer/.env`, `apps/rider/.env`.

## Run

```powershell
pnpm dev:web        # http://localhost:3000
pnpm dev:customer   # scan the QR with Expo Go on an Android phone
pnpm dev:rider
pnpm check          # lint + type-check + tests (run before every commit)
```

## Database (Supabase staging: `aurago-staging`, Mumbai)

```powershell
npx supabase login
npx supabase link --project-ref hsapbgynsjyuubkigncd
npx supabase db push          # apply new migrations
$env:SUPABASE_PROJECT_ID="hsapbgynsjyuubkigncd"; pnpm db:types
```

Never edit an applied migration — add a new file. Never point local dev at production.

### Staging test data and logins

`supabase/seed.sql` (already loaded on staging) creates 2 brands, 3 branches, menus, 4 riders, 2 customers and 3 sample orders.
To log in without SMS, add these under **Supabase Dashboard → Authentication → Sign In / Providers → Phone → Test phone numbers**, OTP `123456`:

| Phone | Role |
|---|---|
| 919000000001 | Admin |
| 919000000002 | Amudham owner (all branches) |
| 919000000003 | Amudham manager (T. Nagar only) |
| 919000000004 | Thendral owner |
| 919000000011 / 12 / 13 | Amudham riders Murugan / Karthik / Selvam (draft) |
| 919000000014 | Thendral rider Ravi |
| 919000000021 / 22 | Customers Priya / Arun |

### Web app (admin + merchant)

`pnpm dev:web` → http://localhost:3000 → sign in with a staff mobile number.
Merchant: Live orders · Riders · Menu · Branch settings · Deliveries report. Admin: Overview · Orders · Restaurants · Staff · Riders · Refunds · Settlements · Reports · Banners · Fees.
Phone login needs the one-time Supabase setup in `docs/api.md` → *Phone login*.

### Customer app

`pnpm dev:customer` → scan the QR in Expo Go → log in with a customer number (Priya `9000000021`, OTP `123456` once it is a test number) or any real number (the OTP appears in the `auth-sms-hook` logs on staging).
Screens: login · Home (tiles, VEG, categories, banners, Near you / Open now) · Search · menu + options sheet · cart (server bill) · Razorpay test payment · order placed → tracking (rider, distance, OTP; live map comes with the Ola Maps key) · Orders · Account · addresses.
Razorpay test payments: card `4111 1111 1111 1111`, any future expiry, any CVV, or UPI `success@razorpay`.
`pnpm --filter @aurago/customer test` runs the feed-filter and item-option unit tests.

### Server API

See `docs/api.md` for Edge Functions, RPCs, the order state machine and timers.

### Tests

- `supabase/tests/web_admin.sql` — 35 checks: admin/merchant RPCs, reports, storage and rider guards.
- `supabase/tests/core_logic.sql` — 73 checks: pricing, serviceability, checkout → order, state machine, OTP, refunds, timers.
- `supabase/tests/rider_app.sql` — 55 checks: heartbeat and stale riders, auto-offline on a missed order, one order per rider, rider RPCs, what a rider sees before/after acknowledging, push queue, OTP reset, admin cancel after pickup, private order channel.
- `supabase/functions/_shared/*.test.ts` — webhook signatures and push messages: `npx deno test supabase/functions`

### Access (RLS) tests

`supabase/tests/rls_access.sql` logs in as every role and checks 62 rules (who sees which orders, OTP privacy, rider documents, round-robin). It runs in one transaction and rolls back.

```powershell
psql "<staging connection string>" -f supabase/tests/rls_access.sql   # every row must show ok = t
```
