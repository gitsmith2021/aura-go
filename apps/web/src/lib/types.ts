// Row shapes the web app reads. Replace with generated DB types once `pnpm db:types` is run.
import type { OrderStatus } from '@aurago/shared';

export type Role = 'customer' | 'merchant_owner' | 'merchant_manager' | 'rider' | 'admin';
export type RiderStatus = 'draft' | 'verified' | 'active' | 'suspended';
export type DocType = 'driving_licence' | 'vehicle_rc' | 'insurance' | 'id_proof' | 'photo' | 'other';
export const REQUIRED_DOCS: DocType[] = ['driving_licence', 'vehicle_rc', 'id_proof', 'photo'];
export const OPTIONAL_DOCS: DocType[] = ['insurance', 'other'];

export type Profile = { id: string; role: Role; full_name: string | null; phone: string | null; is_active: boolean };

export type MyOutlet = {
  outlet_id: string; outlet_name: string; brand_id: string; brand_name: string; is_owner: boolean;
  is_paused: boolean; status: 'pending' | 'active' | 'inactive'; accept_timeout_s: number;
};

export type Address = { label?: string; line1?: string; line2?: string | null; landmark?: string | null; city?: string; pincode?: string };

export type BoardOrder = {
  id: string; order_no: number; status: OrderStatus; placed_at: string; accepted_at: string | null; ready_at: string | null;
  picked_up_at: string | null; rider_id: string | null; item_total: number; grand_total: number; notes: string | null;
  address_snapshot: Address; customer_phone: string; outlet_id: string;
  order_items: { name: string; variant_name: string | null; quantity: number; addons: { name: string }[] }[];
  delivery_assignments: { id: string; rider_id: string; status: string; ack_deadline: string }[];
};

export type Rider = {
  id: string; brand_id: string; full_name: string; phone: string; vehicle_number: string | null; status: RiderStatus;
  bg_verified_at: string | null; bg_notes: string | null; is_online: boolean; last_seen_at: string | null; created_at: string;
  rider_outlets?: { outlet_id: string }[];
};

export type RiderDoc = { id: string; rider_id: string; doc_type: DocType; file_path: string; uploaded_at: string };

export type Category = { id: string; brand_id: string; name: string; sort_order: number };
export type Variant = { id?: string; item_id?: string; name: string; price_delta: number };
export type Addon = { id?: string; group_id?: string; name: string; price: number };
export type AddonGroup = { id?: string; item_id?: string; name: string; min_select: number; max_select: number; addons: Addon[] };
export type Item = {
  id: string; brand_id: string; category_id: string | null; name: string; description: string | null; image_url: string | null;
  base_price: number; is_veg: boolean; is_active: boolean; sort_order: number;
  item_variants: Variant[]; addon_groups: AddonGroup[];
};
export type Override = { outlet_id: string; item_id: string; price: number | null; in_stock: boolean };
