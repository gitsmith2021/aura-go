-- Indexes for foreign keys used by joins and RLS checks (Supabase performance advisor).
create index if not exists addon_groups_item_idx           on public.addon_groups (item_id);
create index if not exists addons_group_idx                on public.addons (group_id);
create index if not exists categories_brand_idx            on public.categories (brand_id);
create index if not exists items_category_idx              on public.items (category_id);
create index if not exists item_variants_item_idx          on public.item_variants (item_id);
create index if not exists outlet_item_overrides_item_idx  on public.outlet_item_overrides (item_id);
create index if not exists merchant_staff_brand_idx        on public.merchant_staff (brand_id);
create index if not exists merchant_staff_outlet_idx       on public.merchant_staff (outlet_id);
create index if not exists delivery_assignments_rider_idx  on public.delivery_assignments (rider_id);
create index if not exists payments_order_idx              on public.payments (order_id);
create index if not exists refunds_payment_idx             on public.refunds (payment_id);
create index if not exists rider_documents_rider_idx       on public.rider_documents (rider_id);
create index if not exists rider_location_trail_rider_idx  on public.rider_location_trail (rider_id, recorded_at);
