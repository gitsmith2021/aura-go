/** Client-side types for the Stage 2 server API (Edge Functions + RPCs). Totals always come from the server. */
import type { Database } from '../db/database.types';

export type OrderStatus = 'placed' | 'accepted' | 'preparing' | 'ready' | 'picked_up' | 'delivered' | 'rejected' | 'cancelled';

export type CartLineInput = { itemId: string; variantId?: string | null; addonIds?: string[]; qty: number };

export type PricedLine = {
  itemId: string; name: string; isVeg: boolean; variantId: string | null; variantName: string | null;
  addons: { id: string; name: string; price: number }[]; unitPrice: number; qty: number; lineTotal: number;
};

export type Bill = { itemTotal: number; deliveryFee: number; platformFee: number; taxTotal: number; grandTotal: number };

/** rpc('quote_cart') */
export type Quote = Bill & { outletId: string; addressId: string; distanceM: number; etaMin: number; lines: PricedLine[] };

/** POST functions/v1/checkout-create → data */
export type CheckoutCreated = {
  checkoutId: string;
  razorpay: { keyId: string; orderId: string; amount: number; currency: 'INR' };
  bill: Bill & { lines: PricedLine[] };
  expiresAt: string;
};

/** rpc('order_transition') */
export type TransitionResult = {
  orderId: string; from: OrderStatus; to: OrderStatus; riderId: string | null;
  needsManualAssign: boolean; refundQueued: boolean;
};

/** rpc('serviceable_outlets') row */
export type ServiceableOutlet = {
  outlet_id: string; brand_id: string; brand_name: string; outlet_name: string; logo_url: string | null;
  distance_m: number; eta_min: number; delivery_fee: number; min_order_value: number;
  is_open: boolean; is_paused: boolean; orders_30d: number;
};

/** Error envelope returned by every Edge Function. */
export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: { code: ApiErrorCode; message?: string; details?: unknown } };

/** Codes raised by the database (public.app_error) and Edge Functions. Map to text with strings().errors. */
export const apiErrorCodes = [
  'UNAUTHORIZED', 'FORBIDDEN', 'INVALID_INPUT', 'INTERNAL', 'PAYMENT_PROVIDER_ERROR',
  'CART_EMPTY', 'CART_TOO_LARGE', 'OUTLET_UNAVAILABLE', 'OUTLET_PAUSED', 'OUTLET_CLOSED',
  'ADDRESS_NOT_FOUND', 'OUT_OF_DELIVERY_AREA', 'INVALID_QUANTITY', 'ITEM_UNAVAILABLE', 'ITEM_OUT_OF_STOCK',
  'VARIANT_REQUIRED', 'INVALID_VARIANT', 'INVALID_ADDON', 'ADDON_SELECTION_INVALID', 'BELOW_MIN_ORDER',
  'NOT_A_CUSTOMER', 'ORDER_NOT_FOUND', 'TRANSITION_NOT_ALLOWED', 'OTP_INVALID', 'OTP_LOCKED',
  'RIDER_NOT_ACTIVE', 'ASSIGNMENT_NOT_FOUND', 'ASSIGNMENT_EXPIRED', 'RIDER_NOT_AVAILABLE', 'RIDER_BUSY',
] as const;
export type ApiErrorCode = (typeof apiErrorCodes)[number];

export type OrderRow = Database['public']['Tables'] extends { orders: { Row: infer R } } ? R : Record<string, unknown>;
