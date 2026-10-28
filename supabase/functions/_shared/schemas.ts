import { z } from 'npm:zod@4.6.7';

export const cartLine = z.object({
  itemId: z.uuid(),
  variantId: z.uuid().nullish(),
  addonIds: z.array(z.uuid()).max(10).default([]),
  qty: z.int().min(1).max(20),
});

export const checkoutCreateInput = z.object({
  outletId: z.uuid(),
  addressId: z.uuid(),
  lines: z.array(cartLine).min(1).max(30),
  notes: z.string().trim().max(300).optional(),
});
export type CheckoutCreateInput = z.infer<typeof checkoutCreateInput>;

export const completeDeliveryInput = z.object({
  orderId: z.uuid(),
  otp: z.string().regex(/^\d{4}$/),
});

// Only the webhook fields we use; everything else is ignored.
export const razorpayEvent = z.object({
  event: z.string(),
  payload: z.object({
    payment: z.object({ entity: z.object({ id: z.string(), order_id: z.string().nullable(), amount: z.number(), status: z.string() }) }).optional(),
    refund: z.object({ entity: z.object({ id: z.string(), payment_id: z.string(), amount: z.number(), status: z.string() }) }).optional(),
  }),
});
