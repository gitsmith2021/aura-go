import type { OrderStatus } from '@aurago/shared';

export type Profile = { id: string; role: string; full_name: string | null; phone: string | null; is_active: boolean };

export type RiderStatus = 'draft' | 'verified' | 'active' | 'suspended';

/** rpc('rider_home') */
export type RiderHome = {
  riderId: string; name: string; status: RiderStatus; isActive: boolean; isOnline: boolean;
  vehicleNumber: string | null; brandName: string;
  outlets: { id: string; name: string; phone: string | null }[];
  deliveredToday: number; serverTime: string;
};

/** rpc('rider_current_job') — `customer` stays null until the rider acknowledges. */
export type RiderJob = {
  assignmentId: string; assignmentStatus: 'pending_ack' | 'acknowledged'; assignedAt: string; ackDeadline: string;
  serverTime: string;
  order: { id: string; orderNo: number; status: OrderStatus; items: { name: string; variantName: string | null; qty: number }[] };
  outlet: { name: string; address: string; phone: string | null; lat: number; lng: number };
  drop: { area: string; distanceM: number };
  customer: null | {
    name: string | null; phone: string; line1: string | null; line2: string | null; landmark: string | null;
    city: string | null; pincode: string | null; lat: number; lng: number;
  };
};

/** rpc('rider_heartbeat') */
export type Heartbeat = { online: boolean; status: RiderStatus; serverTime: string };

/** rpc('rider_delivery_history') row */
export type HistoryRow = {
  order_id: string; order_no: number; outlet_name: string; status: OrderStatus;
  picked_up_at: string | null; delivered_at: string | null;
};
