# Aura Go — Screen Spec (Phase 1)

Figma file: **Food Delivery App Model** → pages `07 · Hi-Fi Mockups` (final screens) and `08 · Prototype` (clickable flows).
Screen codes match Figma (C = customer, R = rider, M = merchant). Build from tokens in `packages/shared/src/theme/tokens.ts`.
Data, states and rules come from `CLAUDE.md` and the Supabase schema — this file covers layout and behaviour.

## Design rules (apply everywhere)

1. **Hybrid dark/light.** Dark `brand.purple900` hero band only on **Home (C03)**, **Restaurant menu header (C04)**, **rider Home header (R01)**, **rider alert (R02)** and the **merchant sidebar**. Everything else is light (`surface.white` / `surface.canvas`).
2. **Glass only on dark.** Frosted glass (`glass` token, `expo-blur` on native, `.glass` on web) for tiles, chips, icon buttons and selected nav items that sit on purple-900. Never on light backgrounds.
3. **Light cards = 1px border, no shadow.** `border.default`, radius `lg` (12). Shadows only on floating things: bottom nav, cart bar, sticky footers, search pill (`raised`) and bottom sheets (`sheet`).
4. **Tight radii.** Cards 12, inputs/buttons 8–12, sheets 16 (top corners), pills/avatars full. No radius above 16 except pills/circles.
5. **Floating bottom nav.** White pill, height 60, 16px from sides and bottom, `raised` shadow, **icons only** (24px). Active tab = `brand.purple100` pill + `text.brand` icon. Each tab still has an `accessibilityLabel` ("Home", "Search", "Orders", "Account"). Scroll content needs `paddingBottom: 96`.
6. **Type:** Plus Jakarta Sans only. Use `typography.*` presets; prices use `numericPrice`, OTPs `numericOtp`.
7. **Accent discipline:** gold (`brand.gold500`) for at most one highlight per screen (active tab icon, first promo, OTP card, countdown ring).
8. **Photos:** restaurant and dish images from Supabase Storage; show `brand.purple100` + store icon placeholder while loading or if missing. Text on photos always sits on a dark gradient (bottom 50%, purple-900 → 85%).
9. **Strings via i18n map** (Tamil later). Layouts must tolerate ~30% longer labels.
10. **Touch targets:** ≥ 44px; rider app ≥ 56px for primary actions.

## Components (Figma `06 · Design System` → code)

| Figma component | Variants / props | Code (suggested) |
|---|---|---|
| Button | Style: Primary/Secondary/Ghost · Size: Large 52 / Medium 44 / Small 36 · State: Default/Disabled · optional leading icon | `<Button variant size disabled icon>` |
| Input | Default / Focused / Filled / Error / Disabled · label, helper, leading icon | `<TextField>` |
| Chip | Selected on/off | `<Chip selected>` |
| Status badge | 8 order statuses (see `orderStatusColor`) | `<StatusBadge status>` |
| Toggle, Checkbox, Radio | on/off | native-styled |
| Quantity stepper | ADD → − n + | `<QtyStepper value onChange>` |
| Menu item | Veg / Non-veg mark, name, price, description, image, stepper | `<MenuItemRow>` |
| Restaurant card | open / closed (dimmed, "Opens 6 pm") | `<RestaurantCard>` |
| Order card (merchant) | New / Preparing / Ready | `<OrderCard stage>` |
| Bottom nav | 4 active states, icon-only floating pill | `<FloatingTabBar>` (custom Expo Router tab bar) |
| App bar | title + back | `<AppBar title onBack>` |
| Icons | 26 × 24px, 1.8 stroke, `currentColor` | lucide-react-native equivalents are fine |

---

## Customer app (Expo, Android) — `apps/customer`

| Code | Screen | Route | Key content | Interactions |
|---|---|---|---|---|
| C01 | Phone login | `/(auth)/login` | Purple-900 header with wordmark + tagline; white sheet (top radius 16) with "Welcome", mobile Input (+91 prefix), Primary "Get OTP", terms caption | Get OTP → C02. Validate 10-digit Indian mobile before enabling. |
| C02 | OTP verification | `/(auth)/otp` | App bar "Verify number", phone shown, 6 OTP boxes (filled = purple-100, active = focus border), resend countdown 30 s | Android SMS auto-read. Verify → first-time users go to name step, others to C03. |
| C03 | Home | `/(tabs)/` | **Dark band:** address row (pin, label, chevron, full address, avatar) · 3 glass tiles **Most Ordered / Under 15 Mins / Chaats & Drinks** (active = gold border + gold icon disc) · white search pill (search icon, placeholder, divider, mic) + VEG toggle card · category tabs (All, Tiffin, Meals, Biryani, Sweets; active = white text + gold underline) · horizontal promo banners (first gold, others glass). **Light feed:** segmented control **Near you · Open now**, 2-column restaurant photo cards (ETA over gradient), floating nav. | Tile = feed filter. "Most Ordered" ranks outlets by delivered orders in the last 30 days (renamed "Top Rated" when ratings ship in Phase 2). "Under 15 Mins" = estimated delivery ≤ 15 min; if none qualify, show the fastest outlets with a note. "Chaats & Drinks" = category filter. "Near you" sorts by distance; "Open now" hides closed/paused outlets. Promo banners are **admin-managed banners** (image/text + link), not coupons. Only outlets serving the selected address are listed. Card → C04. |
| C04 | Restaurant menu | `/restaurant/[outletId]` | Photo header with purple-900 gradient + glass back/search buttons · purple-900 info block (name, cuisines, open-until, branch, distance, ETA) · sticky category tabs · Menu item rows · floating cart bar (items · total, "View cart") | Item with options → C05 sheet; without → add directly. Cart bar → C06. Closed/paused outlet: disable ADD, show banner. |
| C05 | Item options sheet | modal sheet | Dish photo hero (top 240), sheet overlaps by 32 · veg mark + name + close · description · "Choose size" (Required badge, radios) · "Add-ons" (Optional, checkboxes with +₹) · footer: stepper + "Add item · ₹total" | Total updates live. Required groups must be chosen before Add. Add/close → back to C04. |
| C06 | Cart & bill | `/cart` | App bar "Cart" · items card (outlet, rows with stepper + line price, "+ Add cooking instructions") · Bill details card (item total, delivery fee, platform fee, GST, **To pay**) · Deliver-to card with Change · sticky footer: "Pay ₹x" + "UPI · Cards · Wallets — secured by Razorpay" | All amounts come from the server pricing function — never computed in the app. Pay → create Razorpay order (Edge Function) → checkout → C07. |
| C07 | Order placed · waiting | `/order/[id]` (state `placed`) | Success check disc · "Order placed!" · waiting copy · progress bar (3-min accept window) · info note "Full refund if it isn't accepted" · summary card with Placed badge · Track order (Secondary) · Cancel order (Ghost) | Cancel only before acceptance (auto refund). Realtime: on `accepted` → C08. On `rejected`/timeout → refund screen state. |
| C08 | Live tracking | `/order/[id]` (accepted → delivered) | Map (Ola Maps tiles, route, rider + home markers) with glass back button · sheet: status title + ETA + badge · 4-step timeline · rider row (avatar, name, vehicle no., call) · **gold Delivery OTP card** | Rider position via Realtime channel `order:{id}`. OTP from `order_otps` (customer-only). Call uses masked number later; direct dial in Phase 1. |

Other customer screens in the IA (Search, Orders list, Order details, Account, Saved addresses, Help) follow the same patterns: light background, App bar, bordered cards, floating nav on tab screens.

## Rider app (Expo, Android) — `apps/rider`

| Code | Screen | Route | Key content | Interactions |
|---|---|---|---|---|
| R01 | Home · online | `/(tabs)/` | Purple-900 header: greeting + name, **glass Online switch** · waiting card (pulse disc, mapped branches) · Today stats (deliveries, branches) · recent deliveries · floating nav (Home, History, Profile) | Online toggle updates `riders.is_online` via RPC and starts/stops the foreground location service. |
| R02 | Assignment alert | full-screen modal | Purple-900, gold "NEW DELIVERY ASSIGNED", glass countdown ring (60 s, gold stroke) · white order card (Pickup branch + order/items, Drop area + distance, "Prepaid — no cash to collect") · Acknowledge (white, 64 tall) · "Can't take it? Call your branch manager." | Sound + vibration, shows over lock screen. **No decline.** Timeout → server reassigns (round-robin). Acknowledge → R03. |
| R03 | Pickup | `/delivery/[id]/pickup` | App bar, 3-step progress (Pickup · Drop · OTP) · branch card (Navigate, Call) · items list · warning tip "Match #id on the bag" · footer "Mark picked up" (56 tall) | Navigate = Google Maps deep link. Mark picked up → `picked_up` → R04. |
| R04 | Drop | `/delivery/[id]/drop` | Map preview · customer card (name, address, landmark, Navigate, Call) · "Prepaid · no cash to collect" chip · footer "Arrived — enter OTP" | Customer details visible only while assigned. → R05. |
| R05 | Enter delivery OTP | `/delivery/[id]/otp` | 4 OTP boxes · hint · large numeric keypad · footer "Complete delivery" | Submit to complete-delivery Edge Function; wrong code → error + retry. Success → `delivered` → R01. |

## Merchant web app (Next.js, tablet 1280×800) — `apps/web`

| Code | Screen | Route | Key content | Interactions |
|---|---|---|---|---|
| M01 | Live orders | `/merchant/orders` | Purple-900 sidebar (logo, **glass branch selector**, nav with count badge, user) · title + date · "Accepting orders" toggle · purple new-order alert bar (bell, order, countdown, Mute 1 min) · 4 columns on `surface.canvas`/silver-100: **New · Preparing · Ready · Out for delivery** with Order cards | New-order sound repeats until handled. Accept → `accepted` + round-robin assign; Reject (reason) → auto refund. "No rider free — assign manually" state in red with Assign rider. Ready → Reassign rider. Realtime updates. |
| M02 | Add rider | `/merchant/riders/new` | Breadcrumb, title + Draft tag · **Rider details** card (name, mobile used for login, vehicle no., branch mapping checklist — multi-select, own brand only) · **Documents** card (licence, RC, ID, insurance, photo — upload/view) + Background verification checkbox + "Recorded as {user} · {date}" · footer: hint, Save as draft, **Activate & send SMS** (disabled until docs + verification) | Owner-only. Creates auth user via Edge Function; status `draft → verified → active`. Docs to private bucket `rider-docs`. |

Admin screens reuse the same web shell with extra sidebar sections (Restaurants, Riders (all), Refunds, Settlements, Settings) — see Figma `04 · Information Architecture`.

## Prototype flows (Figma `08 · Prototype`)

1. **Customer · Order food:** C01 → C02 → C03 → C04 → C05 (slide up) → C04 → C06 → C07 → C08
2. **Rider · Deliver an order:** R01 → (auto 2.5 s) R02 → R03 → R04 → R05 → R01
3. **Merchant:** M01 ↔ M02 via sidebar
