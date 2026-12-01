import type { OrderStatus } from '@aurago/shared';

export type Profile = { id: string; role: string; full_name: string | null; phone: string | null; is_active: boolean };

export type SavedAddress = {
  id: string; label: string; line1: string; line2: string | null; landmark: string | null; city: string; pincode: string;
  lat: number; lng: number; is_default: boolean;
};

/** rpc('home_outlets') row */
export type HomeOutlet = {
  outlet_id: string; brand_id: string; brand_name: string; outlet_name: string; cover_url: string | null;
  distance_m: number; eta_min: number; delivery_fee: number; min_order_value: number;
  is_open: boolean; is_paused: boolean; orders_30d: number; categories: string[]; has_veg: boolean; all_veg: boolean;
  cuisines: string | null;
};

export type Banner = { id: string; title: string; subtitle: string | null; image_url: string | null; link_type: 'none' | 'outlet' | 'url'; link_value: string | null };

export type MenuVariant = { id: string; name: string; priceDelta: number };
export type MenuAddon = { id: string; name: string; price: number };
export type MenuAddonGroup = { id: string; name: string; min: number; max: number; addons: MenuAddon[] };
export type MenuItem = {
  id: string; name: string; description: string | null; imageUrl: string | null; isVeg: boolean; price: number; inStock: boolean;
  variants: MenuVariant[]; addonGroups: MenuAddonGroup[];
};
export type MenuCategory = { id: string; name: string | null; items: MenuItem[] };
export type OutletMenu = {
  outlet: {
    id: string; name: string; brandName: string; address: string; isOpen: boolean; isPaused: boolean;
    opensAt: string | null; closesAt: string | null; distanceM: number | null; etaMin: number | null;
    deliveryFee: number | null; serviceable: boolean; minOrderValue: number;
  };
  categories: MenuCategory[];
};

export type OrderSummary = {
  id: string; order_no: number; status: OrderStatus; placed_at: string; grand_total: number; checkout_id: string | null;
  outlets: { name: string } | null; order_items: { name: string; quantity: number }[];
};

export type Tracking = {
  orderId: string; status: OrderStatus;
  drop: { lat: number; lng: number };
  outlet: { name: string; phone: string | null; lat: number; lng: number };
  rider: { name: string; vehicleNumber: string | null; phone: string; lat: number | null; lng: number | null; lastSeenAt: string | null } | null;
};
