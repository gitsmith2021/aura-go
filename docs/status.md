# Aura Go — project status

_Updated 1 Dec 2026. Repo: https://github.com/gitsmith2021/aura-go (public). Read `CLAUDE.md` first, then this file._

## Where things stand

| Stage | State |
|---|---|
| 0 Setup — monorepo, apps boot, Supabase staging | Done, merged to `main` |
| 1 Database — migrations, RLS, seed, RLS tests | Done, merged |
| 2 Core logic — pricing, checkout, Razorpay webhook, state machine, round-robin, timers | Done, merged |
| 3 Web app — merchant console + admin | Done, merged |
| 4 Customer app | Done in code, merged. **Not yet tested on a real phone** |
| 5 Rider app | **In progress** — server side done and merged (5a); app half built on branch `stage-5-rider` |
| 6 Testing + field trial | Not started |
| 7 Release — production, EAS builds, Play Store | Not started |

`main` holds Stages 0–5a (PRs #1–#6, merged 1 Dec 2026). Stage branches are kept as the record of each stage.

## Stage 5 detail

**5a — done, live on Supabase staging (migration `20261114102429_rider_app`, Edge Function `push-send`):**
- Round-robin skips riders with no heartbeat for 3 minutes; a missed assignment sets the rider offline and sends a push.
- One active order per rider — manual assign of a busy rider fails with `RIDER_BUSY`.
- Rider RPCs: `rider_home`, `rider_current_job`, `rider_heartbeat`, `register_push_token` / `unregister_push_token`. Customer name, phone and address only after the rider acknowledges.
- Push: `delivery_assignments` insert → `notify_push_svc` → pg_net → `push-send` → Expo push service.
- Branch staff / admin can reset delivery-OTP attempts; admin can cancel after pickup (customer unreachable).
- Realtime channel `order:{id}` is private (customer app updated).
- 17 Dec 2026: `checkout:`, `rider:` and `board:` channels made private too (migration `20261217093800_private_channels`, tests `private_channels.sql` 14/14); "Allow public access" turned off on staging.
- Tests on staging all pass: `rider_app.sql` 55/55, `core_logic.sql` 73/73, `rls_access.sql` 62/62.

**5b — screens built (branch `stage-5-rider`, passes `pnpm check`, Android bundle builds):**
- Foundations: dependencies (approved), `app.json` permissions/plugins, `app.config.ts` (account IDs from env), alert sound + licence, notification channels, location foreground service (`src/lib/tracking.ts`), server-time countdown, data layer (`src/lib/rider.tsx`), UI kit, i18n.
- Screens: root gate (login → wrong app / not active / suspended → app), login + OTP (unknown numbers refused, never signed up), R01 Home (Online switch, notices, current delivery, waiting card, today, recent), R02 full-screen alert layer (60-tick gold countdown ring, sound + vibration, back button blocked, acknowledge only), R03 pickup (enabled only when `ready`), R04 drop (map placeholder until Ola Maps key), R05 OTP keypad (attempts left, lock → call branch), History, Profile, Phone setup (permissions, battery guide picked by phone maker, test sound). Delivery screens follow the server status (`useDeliveryJob`). 19 unit tests.
- **EAS:** Expo org `csbioplants`, project `@csbioplants/aura-go-rider` (slug `aura-go-rider`). `apps/rider/eas.json` has a `development` profile (dev client, internal APK). The cloud build reads its env from EAS environment variables (`development` environment: staging Supabase URL + anon key, `EXPO_PUBLIC_APP_ENV`, `EXPO_OWNER`, `EAS_PROJECT_ID`) because `.env` is git-ignored and not uploaded. Locally put `EXPO_OWNER` and `EAS_PROJECT_ID` in `apps/rider/.env`. Signing keystore is held by Expo. First development build started 1 Dec 2026, **without Firebase** — push needs `google-services.json` and a rebuild.
- Microphone permission (`RECORD_AUDIO`, added by `expo-audio` by default) is switched off and blocked; the app only plays sound.
- **Next:** install the dev build on a test phone and run the rider flow end-to-end against staging; then Firebase + rebuild for push; then PR into `main`.

Design notes: the assignment alert works **without** `USE_FULL_SCREEN_INTENT` — high-priority push on its own `assignments` channel (our sound, vibration, lock screen); the in-app full-screen alert rings when the app is open or the notification is tapped.

## Waiting on the owner (Smith / CS Bio Plants)

| # | Action | Blocks |
|---|---|---|
| 2 | Expo done (org `csbioplants`). Still needed: Firebase project for CS Bio Plants → `google-services.json` for `in.aurago.rider` (never commit it) | Push |
| 3 | Test phones: one Xiaomi, one Oppo/Realme, one Vivo (Android 12–14) | Field testing |
| 4 | Own domain: Supabase Custom Domain or Cloudflare proxy (Jio blocks Supabase) | Users on Jio |
| 5 | MSG91 + DLT templates (OTP and rider invite), then Send SMS hook in dashboard | Real SMS login |
| 6 | Ola Maps key | Map picker, live map |
| 7 | Decide whether the GitHub repo stays public (it names the client) | — |

## Later stages
- **Stage 6:** first run on real phones; end-to-end orders (pay → accept → alert → pickup → OTP → settlement); cancellations, refunds, missed alerts, locked OTP, no signal; small trial with one restaurant.
- **Stage 7:** production Supabase project, production Razorpay keys + webhook, Sentry (not wired yet), EAS production builds, Play Store listings, soft launch.

## Continue on another computer (Windows)

1. Install Node 20+, Git, and the GitHub CLI; `gh auth login`.
2. `git clone https://github.com/gitsmith2021/aura-go.git` → `cd aura-go` → `corepack enable` → `pnpm install`.
3. `git checkout stage-5-rider` (the work in progress).
4. Create the env files — **they are not in git**: `apps/web/.env.local`, `apps/customer/.env`, `apps/rider/.env`. Copy each `.env.example` and fill in the staging Supabase URL and anon key (Supabase dashboard → Project settings → API). Never use production keys.
5. `pnpm check` should pass.
6. Database work: `npx supabase login`, `npx supabase link --project-ref hsapbgynsjyuubkigncd`. Or connect the Supabase connector in Claude.
7. In Claude Code, open the folder and say: _"Read CLAUDE.md and docs/status.md, then continue Stage 5b."_ The earlier chat does not carry over to another computer; this file and the repo are the hand-over.

Working rules: PowerShell + `pnpm.cmd`; ask before new dependencies or services; tokens and i18n only; run `pnpm check` before every commit; one branch + PR per piece of work into `main`; never edit an applied migration.
