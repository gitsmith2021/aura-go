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
| `assign_rider_manually` | merchant / admin | `p_order, p_rider` | Any time before pickup; rider must be active and mapped to the branch |
| `acknowledge_assignment` | rider | `p_assignment` | Within 60 s, else `ASSIGNMENT_EXPIRED` |
| `set_rider_online` | rider | `p_online` | Only `active` riders |
| `update_rider_location` | rider | `p_lat, p_lng` | Call ≤ every 30 s; live position goes over Realtime broadcast `order:{id}` |
| `rider_delivery_history` | rider | `p_limit?` | Past deliveries, no customer details |

## Order state machine (enforced in `transition_order_svc`)

| From → To | Allowed for | Side effect |
|---|---|---|
| placed → accepted | branch staff, admin | Round-robin assigns a rider; `needsManualAssign: true` if none free |
| placed → rejected | branch staff, admin, **timer** (after `accept_timeout_s`, default 180 s) | Full refund queued |
| placed → cancelled | the customer, admin | Full refund queued |
| accepted → preparing → ready | branch staff, admin | — |
| ready → picked_up | assigned rider **after acknowledging**, admin | — |
| picked_up → delivered | rider via `complete-delivery` (OTP) only | Assignment completed |
| accepted / preparing / ready → cancelled | admin only | Refund decided by admin (Stage 3) |

Every transition writes `order_status_events`.

## Timers (pg_cron `aurago-order-timers`, every 30 s → `cron_tick()`)

- Unacknowledged assignments expire after 60 s → next rider by round-robin, or the order appears in `unassigned` (merchant alert).
- Orders not accepted within `outlets.accept_timeout_s` → `rejected` (`merchant_timeout`) + refund.
- Unpaid checkouts expire. If refunds are queued, `refund-worker` is called.

## Environment setup (per Supabase project)

Edge Function secrets: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `CRON_SECRET`.
Vault (SQL, once): `vault.create_secret('<project url>', 'project_url')`, `vault.create_secret('<CRON_SECRET>', 'cron_secret')`.
Razorpay Dashboard → Webhooks: URL `https://<ref>.supabase.co/functions/v1/razorpay-webhook`, secret = `RAZORPAY_WEBHOOK_SECRET`,
events `payment.captured`, `order.paid`, `refund.processed`, `refund.failed`.

## Known limits (Phase 1)

- Opening hours can't cross midnight (split into two rows if needed later).
- ETA is a simple estimate: 15 min prep + 3 min/km.
- Push notifications to riders/merchants come with the apps (Stages 3–5); until then the merchant screen listens on Realtime.
