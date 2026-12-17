# Aura Go — Server API (Stage 2)

Everything the apps call. **All money is computed on the server**; apps only display it.
Types: `packages/shared/src/api/types.ts`. Error text: `strings().errors[code]`.

## Edge Functions (`/functions/v1/…`)

| Function | Caller | Input (zod-validated) | Result |
|---|---|---|---|
| `checkout-create` | customer (JWT) | `{ outletId, addressId, lines: [{ itemId, variantId?, addonIds?, qty }], notes? }` | `CheckoutCreated` — open Razorpay Checkout with `razorpay.keyId / orderId / amount` |
| `complete-delivery` | rider (JWT) | `{ orderId, otp: "1234" }` | `{ orderId, status: 'delivered' }` or `OTP_INVALID` with `attemptsLeft` (locks after 5) |
| `razorpay-webhook` | Razorpay only | raw body + `X-Razorpay-Signature` | Creates the order on `payment.captured` / `order.paid`; tracks `refund.processed` / `refund.failed` |
| `refund-worker` | pg_cron only (`x-cron-secret`) | — | Sends queued refunds to Razorpay |

| `rider-admin` | brand owner / admin (JWT) | `{ action: 'create' \| 'update' \| 'verify' \| 'activate' \| 'suspend' \| 'deactivate', … }` | Rider onboarding. `create` makes the phone-login account; `verify` needs licence, RC, ID proof and photo; `deactivate` bans login immediately (admin re-activates) |
| `staff-admin` | admin (JWT) | `{ action: 'add', fullName, phone, brandId, outletId \| null }` · `{ action: 'remove', staffId }` | Owner (`outletId: null`, all branches) or manager (one branch) |
| `auth-sms-hook` | Supabase Auth only | Standard Webhooks signature | Sends login OTPs via MSG91. On staging (`APP_ENV=staging`) without MSG91 keys, the OTP is written to this function's logs |
| `push-send` | database only (`x-cron-secret`, via pg_net) | `{ userId, kind: 'assignment' \| 'missed_offline', data }` | Sends a push to every device of that user through the Expo push service; removes dead tokens |

All return `{ ok: true, data }` or `{ ok: false, error: { code, message?, details? } }`.

## Payment flow

1. App → `checkout-create` → server prices the cart, stores a **checkout**, creates the Razorpay order.
2. App opens Razorpay Checkout. The app's success callback is **UI only** — show "Confirming payment…".
3. Razorpay → `razorpay-webhook` (signature verified) → `finalize_checkout_svc` creates the **order** (`placed`), items, payment, OTP.
4. App waits for the order: subscribe to `checkouts` (Realtime) for its `checkoutId` until `status = 'paid'` and `order_id` is set, then go to C07.

## RPCs (`supabase.rpc(name, args)`, signed-in users)

| RPC | Who | Args | Notes |
|---|---|---|---|
| `serviceable_outlets` | customer | `p_lat, p_lng` | Outlets delivering there: distance, ETA, fee, open/paused, `orders_30d` (Most Ordered) |
| `quote_cart` | customer | `p_outlet, p_address, p_lines` | Same numbers checkout will charge (commission hidden) |
| `order_transition` | merchant / customer / rider / admin | `p_order, p_to, p_note?` | State machine below. Returns `TransitionResult` |
| `assign_rider_manually` | merchant / admin | `p_order, p_rider` | Any time before pickup; rider must be active and mapped to the branch. `RIDER_BUSY` if the rider is on another active order |
| `reset_delivery_otp_attempts` | merchant (own outlets) / admin | `p_order` | Only while `picked_up`. Clears the wrong-OTP counter (unlocks `OTP_LOCKED`); logged in `order_status_events` |
| `acknowledge_assignment` | rider | `p_assignment` | Before `ack_deadline` (default 60 s, admin setting), else `ASSIGNMENT_EXPIRED` |
| `set_rider_online` | rider | `p_online` | Only `active` riders |
| `update_rider_location` | rider | `p_lat, p_lng` | Call ≤ every 30 s; live position goes over Realtime broadcast `order:{id}` |
| `rider_delivery_history` | rider | `p_limit?` | Past deliveries, no customer details |

### Rider app RPCs (Stage 5)

| RPC | Who | Notes |
|---|---|---|
| `rider_home()` | rider | `{ name, status, isActive, isOnline, vehicleNumber, brandName, outlets[], deliveredToday, serverTime }`; `null` for non-riders |
| `rider_current_job()` | rider | The open assignment or `null`: `{ assignmentId, assignmentStatus, ackDeadline, serverTime, order{ id, orderNo, status, items[] }, outlet{ name, address, phone, lat, lng }, drop{ area, distanceM }, customer }`. `customer` (name, phone, address, lat/lng) is `null` until the rider acknowledges |
| `rider_heartbeat()` | rider | Call every 60 s while online and idle. Updates `last_seen_at` only; returns `{ online, status, serverTime }` so the app notices when the server set it offline |
| `register_push_token(p_token, p_platform?)` / `unregister_push_token(p_token)` | any signed-in user | Expo push token of this device. A token belongs to one account |

Use `serverTime` with `ackDeadline` for the countdown — never the phone's clock alone.

### Rider availability

- Round-robin skips riders whose `last_seen_at` is older than **3 minutes** (app killed, no network).
- A rider who lets an assignment expire is **set offline** and gets the `missed_offline` push. `set_rider_online(true)` brings them back.
- One active order per rider: round-robin and manual assignment both refuse a busy rider.

### Push notifications

`delivery_assignments` insert → trigger → `notify_push_svc()` → pg_net → `push-send` → Expo push service → FCM.
Kinds: `assignment` (channel `assignments`, high priority, TTL = seconds left to acknowledge) and `missed_offline` (channel `status`).
Nothing is sent when the user has no device token. Push failures never block an assignment — Realtime and the expiry timer still work.

### Web app RPCs (Stage 3)

| RPC | Who | Notes |
|---|---|---|
| `my_outlets()` | merchant staff | Branches for the branch selector, with `is_owner` |
| `admin_overview()` | admin | Today's numbers, failed refunds, unassigned orders, pending branches |
| `admin_outlets()` / `admin_save_outlet(...)` | admin | Branches with plain lat/lng; create/edit/approve |
| `admin_cancel_order(p_order, p_refund, p_reason)` | admin | Cancel after acceptance; admin decides the refund |
| `retry_refund(p_refund)` | admin | Failed → requested (cron worker resends) |
| `admin_update_settings(...)` | admin | Delivery-fee slab, platform fee, GST %, acknowledge window (validated) |
| `settlement_report(p_from, p_to)` | admin | Per branch: payout = item total + delivery fee − commission (IST dates) |
| `rider_delivery_report(p_from, p_to)` | staff (own brand) / admin | Deliveries per rider — no earnings |

### Customer app RPCs (Stage 4)

| RPC | Who | Notes |
|---|---|---|
| `my_addresses()` | customer | Saved addresses with plain `lat` / `lng` |
| `save_address(p_id, p_label, p_line1, p_line2, p_landmark, p_city, p_pincode, p_lat, p_lng, p_default)` | customer | Create (`p_id` null) or edit. 6-digit pincode, location inside India; the first address becomes the default |
| `home_outlets(p_lat, p_lng)` | customer | `serviceable_outlets` + `cover_url`, `categories[]`, `has_veg`, `all_veg`, `cuisines` for the Home feed |
| `outlet_menu(p_outlet, p_lat?, p_lng?)` | customer | `{ outlet, categories[{ items[{ variants, addonGroups }] }] }` with branch prices and stock; `serviceable` for the given point |
| `order_tracking(p_order)` | the order's customer | Status, drop point, branch, and the rider (name, vehicle, phone, last position) only while the order is active |

Live rider position: the rider app broadcasts `{ lat, lng }` as event `location` on Realtime channel `order:{order_id}`; the customer app also listens for `orders` row updates on that channel.

**`order:{order_id}` is a private channel** (policies on `realtime.messages`): create it with `{ config: { private: true } }` after `supabase.realtime.setAuth()`.
Join / listen: the order's customer, the assigned rider (after acknowledging, while the order is active), that outlet's staff, admin. Send: the assigned rider only.

**All channels are private.** Every client channel uses `{ config: { private: true } }` after `realtime.setAuth()`. Joining is decided by policies on `realtime.messages`:

| Channel | Used by | Who may join | Rule |
|---|---|---|---|
| `order:{order_id}` | customer order screen, rider tracking | above | `can_view_order` / `can_broadcast_order` |
| `checkout:{checkout_id}` | customer payment screen (Postgres Changes on `checkouts`) | that checkout's customer | `can_listen_topic` |
| `rider:{rider_id}` | rider app (Postgres Changes on assignments, orders, riders) | that rider | `can_listen_topic` |
| `board:{outlet_id}` | merchant orders board (Postgres Changes) | that outlet's staff, admin | `can_listen_topic` |

Postgres Changes on these channels are still filtered by table RLS. A new channel name needs a rule in `can_listen_topic()` (new migration), or it will be refused.
Dashboard setting per project: **Realtime → Settings → "Allow public access" off** (done on staging 17 Dec 2026; repeat on production). Tests: `supabase/tests/private_channels.sql`.

Riders' `status`, verification, phone and online flag can only change through `rider-admin` / rider RPCs (trigger `protect_rider_fields`).
Images: public bucket `public-media` — `banners/…` (admin), `brands/{brand_id}/…` (that brand's owners).

## Order state machine (enforced in `transition_order_svc`)

| From → To | Allowed for | Side effect |
|---|---|---|
| placed → accepted | branch staff, admin | Round-robin assigns a rider; `needsManualAssign: true` if none free |
| placed → rejected | branch staff, admin, **timer** (after `accept_timeout_s`, default 180 s) | Full refund queued |
| placed → cancelled | the customer, admin | Full refund queued |
| accepted → preparing → ready | branch staff, admin | — |
| ready → picked_up | assigned rider **after acknowledging**, admin | — |
| picked_up → delivered | rider via `complete-delivery` (OTP) only | Assignment completed |
| accepted / preparing / ready / picked_up → cancelled | admin only (`admin_cancel_order`) | Refund decided by admin. After pickup this is the path for "customer cannot be reached" |

Every transition writes `order_status_events`.

## Timers (pg_cron `aurago-order-timers`, every 30 s → `cron_tick()`)

- Unacknowledged assignments expire after 60 s → that rider is set offline and notified → next rider by round-robin, or the order appears in `unassigned` (merchant alert).
- Orders not accepted within `outlets.accept_timeout_s` → `rejected` (`merchant_timeout`) + refund.
- Unpaid checkouts expire. If refunds are queued, `refund-worker` is called.

## Environment setup (per Supabase project)

Edge Function secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CRON_SECRET`.
Optional for push: `EXPO_ACCESS_TOKEN` (only if "enhanced push security" is switched on in the Expo account).
`push-send`, `refund-worker`, `razorpay-webhook` and `auth-sms-hook` are deployed with JWT verification off; they check their own secret.
Vault (SQL, once): `vault.create_secret('<project url>', 'project_url')`, `vault.create_secret('<CRON_SECRET>', 'cron_secret')`.
Razorpay Dashboard → Webhooks: URL `https://<ref>.supabase.co/functions/v1/razorpay-webhook`, secret = `RAZORPAY_WEBHOOK_SECRET`,
events `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.

### Phone login (web, customer and rider apps)

1. Supabase Dashboard → Authentication → Sign In / Providers → **Phone**: enable.
2. Authentication → Hooks → **Send SMS hook** → HTTPS → `https://<ref>.supabase.co/functions/v1/auth-sms-hook` → generate secret.
3. Edge Function secrets: `SEND_SMS_HOOK_SECRET` = that secret (`v1,whsec_…`), `APP_ENV` = `staging`.
   Later: `MSG91_AUTH_KEY`, `MSG91_OTP_TEMPLATE_ID` (+ `MSG91_OTP_VAR`), `MSG91_RIDER_INVITE_TEMPLATE_ID` once DLT templates are approved.
4. Optional: Phone provider → **Test phone numbers** (e.g. `919000000001=123456`) to skip SMS for seed accounts.

Until MSG91 is set up on staging, read the OTP from Edge Functions → `auth-sms-hook` → Logs.

## Known limits (Phase 1)

- Opening hours can't cross midnight (split into two rows if needed later).
- ETA is a simple estimate: 15 min prep + 3 min/km.
- Push notifications go to riders only (assignment, set offline). The merchant screen listens on Realtime; customers get no push yet.
