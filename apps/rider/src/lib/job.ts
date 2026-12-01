/** Where an acknowledged job stands in the rider's flow (pure — unit tested). */
import type { OrderStatus } from '@aurago/shared';

/** The delivery screen that matches the order's status. R05 (OTP) is part of the drop step. */
export type Step = 'pickup' | 'drop';

export const stepOf = (status: OrderStatus): Step => (status === 'picked_up' ? 'drop' : 'pickup');

export const deliveryPath = (orderId: string, status: OrderStatus) => `/delivery/${orderId}/${stepOf(status)}`;

/** The server allows ready → picked_up only. */
export const canPickUp = (status: OrderStatus) => status === 'ready';

export const itemCount = (items: { qty: number }[]) => items.reduce((n, i) => n + i.qty, 0);
