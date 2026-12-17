# CLAUDE.md — Food Delivery Platform (CS Bio Plants)

Read this file at the start of every session. It is the source of truth for architecture, business rules and conventions. If a request conflicts with this file, stop and ask.

## What we are building

A lightweight food delivery marketplace for one city zone. Many restaurant brands, each with one or more branches (outlets). Customers order and pay online; each restaurant delivers with **its own riders**. Pharmacy and supermarket come later, so keep the catalog generic (`outlets.vertical`).

Target: 80–100 orders/day at launch. Build for correctness and simplicity, not scale.

## Apps (monorepo)

```
apps/
  customer/   Expo (React Native) — Android first
  rider/      Expo (React Native) — Android only
  web/        Next.js (App Router) — admin + merchant, role-based routes
packages/
  shared/     TypeScript types, zod schemas, pricing helpers, Supabase client factory
supabase/
  migrations/ SQL migrations (never edit an applied migration; add a new one)
  functions/  Edge Functions (Deno, TypeScript)
  seed.sql    Test data for staging
```

Package manager: pnpm workspaces. TypeScript strict mode everywhere.

## Stack

| Concern | Choice |
| --- | --- |
| Mobile | Expo (React Native), Expo Router, EAS Build + EAS Update |
| Web | Next.js App Router, Tailwind, shadcn/ui |
| Backend | Supabase: Postgres + PostGIS, Auth (phone OTP), Realtime, Storage, Edge Functions |
| Payments | Razorpay (online only — no COD in Phase 1) |
| Maps | Ola Maps (autocomplete, reverse geocode, tiles); rider navigation via Google Maps deep link |
| Push | Expo Notifications (FCM) |
| SMS OTP | MSG91, DLT registered, via Supabase Auth SMS hook |
| Errors | Sentry |

Two Supabase projects: **staging** (all development) and **production** (release only). Never point local dev at production.

## Roles

| Role | App | Scope |
| --- | --- | --- |
| `customer` | customer | Own profile, addresses, orders |
| `merchant_owner` | web | All outlets of their brand |
| `merchant_manager` | web | Only outlets they are mapped to |
| `rider` | rider | Only orders assigned to them |
| `admin` | web | Everything (platform operations) |

Merchant scope comes from `merchant_staff`: `outlet_id IS NULL` means all outlets of the brand.

## Business rules (do not change without asking)

### Riders — restaurant-owned, no shared pool
- Riders are created **by the merchant** (or admin) in the web app. There is **no rider self sign-up**.
- Onboarding: merchant enters details → uploads documents collected in person → records background verification → activates. Status flow: `draft → verified → active → suspended`.
- Creating a rider creates a Supabase Auth user with the rider's phone (Edge Function with service role). The rider receives an SMS with the app link and logs in with **phone OTP**. No passwords.
- A rider belongs to **one brand** and is mapped to **one or more outlets of that brand** (`rider_outlets`). Mapping a rider to another brand's outlet must be rejected (DB trigger enforces this).
- A rider only ever sees orders of outlets they are mapped to, and only orders assigned to them.
- Admin can view, suspend or deactivate any rider. Deactivating blocks login immediately.
- The **restaurant pays its riders directly**. The platform does not calculate rider earnings or payouts — only a deliveries-per-rider report.

### Round-robin assignment
Triggered when the merchant accepts an order:
1. Candidates = riders mapped to the order's outlet, `status = 'active'`, `is_online = true`, **heartbeat in the last 3 minutes** (`last_seen_at`), not currently on an active order, and not already expired on this order.
2. Pick the next candidate after `outlets.rr_last_rider_id` (ordered by rider id, wrapping around). Update the pointer.
3. Create a `delivery_assignments` row with a 60-second `ack_deadline` and push-notify the rider.
4. If not acknowledged in time → mark `expired`, **set that rider offline and notify them** ("You were set offline because you missed an order"; one tap brings them back online), then assign the next candidate.
5. If no candidate → order stays unassigned and the **merchant is alerted** to assign manually.
6. Merchant can reassign any order at any time before pickup.

- Assignment is not an offer — riders acknowledge, they cannot decline. Logic lives in `assign_next_rider()` (SQL) and an expiry job.
- **Heartbeat:** while online the rider app calls `rider_heartbeat()` every 60 s (or `update_rider_location` while on an order). It updates `last_seen_at` only — no location trail row.
- **One active order per rider** (no batching in Phase 1). Manual assignment of a rider who is on another active order is refused with `RIDER_BUSY`.
- A rider sees the customer's name, phone and address only **after acknowledging** the assignment.

### Money
- Customer pays: item total + delivery fee + platform fee + taxes. Online only.
- **Delivery fee goes to the restaurant.**
- Platform earns: commission (`brands.commission_pct` on item total) + platform fee.
- Restaurant settlement = item total + delivery fee − commission. Weekly export from admin.
- Store money as `numeric(10,2)` rupees. **All totals are computed on the server.** Never trust prices, fees or totals sent by a client.

### Payments
- Razorpay order is created by an Edge Function, never from the app.
- An order is marked paid **only** from the signature-verified Razorpay webhook. The app callback is UI only.
- Merchant rejection, merchant timeout or cancellation before acceptance → automatic full refund.

## Order state machine

```
placed (paid) → accepted → preparing → ready → picked_up → delivered
placed → rejected        (merchant rejects or times out → auto refund)
placed → cancelled       (customer cancels before acceptance → auto refund)
accepted|preparing|ready|picked_up → cancelled   (admin only, refund decided by admin)
```

- There is no "delivery failed" state in Phase 1. If the customer cannot be reached after pickup: the rider waits and calls, the merchant contacts the admin, and the admin cancels the order and decides the refund.
- After 5 wrong delivery OTPs the order is locked. Branch staff (own outlets) or the admin can **reset the OTP attempts**; the reset is recorded in `order_status_events`.

- Every transition writes a row to `order_status_events`.
- Clients never update `orders.status` directly. All transitions go through RPC functions / Edge Functions that check the actor's role and the allowed transition.
- Delivery is completed only with the 4-digit OTP the customer shows the rider. The OTP lives in `order_otps` (customer-readable only) so riders can never read it; the rider submits it to the complete-delivery Edge Function, which checks it.

## Security rules
- RLS is enabled on **every** table. New table = new policies in the same migration.
- The service-role key is used **only** inside Edge Functions. Never in apps, never in the repo.
- Secrets live in environment variables / Supabase secrets. Never commit `.env`.
- Customer address and phone are visible to the rider only while the order is assigned to them (from acknowledgement until it is delivered or cancelled).
- **Every Realtime channel is private** ("Allow public access" is off in Realtime settings). Clients must use `config: { private: true }` and call `realtime.setAuth()` first. Who may join:
  - `order:{order_id}`: the order's customer, its assigned rider, that outlet's staff and admin; only the assigned rider may send.
  - `checkout:{checkout_id}`: that checkout's customer.
  - `rider:{rider_id}`: that rider.
  - `board:{outlet_id}`: that outlet's staff and admin.
  - A new channel needs a rule in `can_listen_topic()` (new migration) before it will connect.
- Rider documents live in a private Storage bucket (`rider-docs`), readable only by that brand's merchant staff and admins, via signed URLs.

## Live tracking
- Rider app sends location every ~5 s while on an active order, over a Supabase Realtime broadcast channel `order:{order_id}`.
- Also update `riders.last_location`/`last_seen_at` at most every 30 s, and append to `rider_location_trail` at most every 30 s (for disputes). Do not write every GPS ping to the database.
- Rider app must run location as an Android foreground service with a persistent notification. Test on low-cost Xiaomi/Oppo/Vivo phones.

## Design system (Aura Go)
- Figma: **Food Delivery App Model** — `06 · Design System` (tokens, components), `07 · Hi-Fi Mockups` (final screens), `08 · Prototype`.
- Screen-by-screen spec: `docs/design/screens.md`. Build screens to match it; ask before deviating.
- Tokens: `packages/shared/src/theme/tokens.ts` (React Native) and `tokens.css` + `apps/web/tailwind.preset.ts` (web). **Never hard-code colours, spacing, radii, shadows or font sizes** — import tokens. Light mode only in Phase 1.
- Brand: royal purple (`purple-900` / `purple-700`), gold accent used sparingly, silver neutrals, dark-grey text. Font: Plus Jakarta Sans only.
- Hybrid layout: dark purple-900 hero band only on customer Home, restaurant menu header, rider Home header/alert, merchant sidebar. Everything else light.
- Frosted glass (`glass` token, `expo-blur`) **only on dark areas**. Light cards use a 1px `border.default` and no shadow; shadows only on floating elements (bottom nav, cart bar, sticky footers, sheets).
- Radii are tight: max 16 except pills/circles (`radius.full`).
- Bottom nav: floating white pill, 60 tall, 16px inset, icon-only with `accessibilityLabel` on every tab; scroll content gets `paddingBottom: 96`.
- Promo cards on Home are admin-managed banners (no coupon logic in Phase 1).
- Home tiles: **Most Ordered** (by delivered orders, last 30 days; becomes "Top Rated" when ratings ship), **Under 15 Mins**, **Chaats & Drinks**. Feed switch: **Near you · Open now**.

## Conventions
- Shared types and zod schemas in `packages/shared`; generate DB types with `supabase gen types typescript`.
- Database: snake_case. TypeScript: camelCase. Map at the data layer.
- Timestamps are `timestamptz`, stored in UTC, displayed in IST (Asia/Kolkata).
- UI text must be easy to translate later (no hard-coded strings scattered in components; use a simple i18n map).
- Small, focused components. No premature abstractions.
- Every Edge Function validates input with zod and returns typed errors.
- Server API (Edge Functions, RPCs, state machine, timers): `docs/api.md`. Business-rule errors are short codes raised by `public.app_error()` (e.g. `OUTLET_CLOSED`); the apps map them via `strings().errors`.
- `*_svc` SQL functions are service-only (Edge Functions / cron). Client RPCs use `auth.uid()` and are granted to `authenticated`.
- Database tests: `supabase/tests/*.sql` (run against staging; they roll back). Edge Function unit tests: `deno test supabase/functions`.

## Workflow
- One stage per git branch. Plan first, then implement, then commit after each working feature.
- Run lint, type-check and tests before every commit.
- Ask before adding a new dependency or a new third-party service.

## Build stages (8 weeks)
0. Setup — monorepo, apps boot, Supabase staging connected
1. Database — migrations, RLS, seed
2. Core logic — serviceability, pricing, place order, Razorpay + webhook, transitions, round-robin
3. Web app — admin + merchant (including rider management)
4. Customer app
5. Rider app
6. Testing + field trial
7. Release — production keys, EAS builds, Play Store, soft launch

## Out of scope for Phase 1 (do not build)
iOS apps, cash on delivery, coupons, ratings, rider earnings/payouts, shared rider pool, order batching, reports beyond the weekly settlement export, pharmacy, supermarket.
