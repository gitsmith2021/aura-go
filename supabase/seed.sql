-- =====================================================================
-- Aura Go — STAGING seed data. Never run against production.
-- Safe to re-run: every row uses a fixed id and ON CONFLICT DO NOTHING.
-- Sample locations are in Chennai; replace with the launch city later.
--
-- Test logins (phone OTP). Add these numbers under Supabase Dashboard →
-- Authentication → Phone → "Test phone numbers" with OTP 123456 to log in
-- without SMS:
--   919000000001  Admin (platform)
--   919000000002  Amudham — owner (all branches)
--   919000000003  Amudham — manager (T. Nagar only)
--   919000000004  Thendral — owner
--   919000000011  Rider Murugan  — Amudham, Anna Nagar + T. Nagar, active
--   919000000012  Rider Karthik  — Amudham, Anna Nagar, active
--   919000000013  Rider Selvam   — Amudham, T. Nagar, draft (not yet verified)
--   919000000014  Rider Ravi     — Thendral, Velachery, active
--   919000000021  Customer Priya
--   919000000022  Customer Arun
-- =====================================================================

-- ---------------------------------------------------------------------
-- Auth users (the on_auth_user_created trigger creates their profiles)
-- ---------------------------------------------------------------------
insert into auth.users (instance_id, id, aud, role, phone, phone_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
select '00000000-0000-0000-0000-000000000000', u.id::uuid, 'authenticated', 'authenticated', u.phone, now(),
       '{"provider":"phone","providers":["phone"]}'::jsonb, jsonb_build_object('full_name', u.name), now(), now(),
       '', '', '', ''
from (values
  ('00000000-0000-4000-a000-000000000001', '919000000001', 'Aura Admin'),
  ('00000000-0000-4000-a000-000000000002', '919000000002', 'Lakshmi (Amudham owner)'),
  ('00000000-0000-4000-a000-000000000003', '919000000003', 'Senthil (Amudham T. Nagar manager)'),
  ('00000000-0000-4000-a000-000000000004', '919000000004', 'Farhan (Thendral owner)'),
  ('00000000-0000-4000-a000-000000000011', '919000000011', 'Murugan'),
  ('00000000-0000-4000-a000-000000000012', '919000000012', 'Karthik'),
  ('00000000-0000-4000-a000-000000000013', '919000000013', 'Selvam'),
  ('00000000-0000-4000-a000-000000000014', '919000000014', 'Ravi'),
  ('00000000-0000-4000-a000-000000000021', '919000000021', 'Priya'),
  ('00000000-0000-4000-a000-000000000022', '919000000022', 'Arun')
) as u(id, phone, name)
on conflict (id) do nothing;

-- Names and roles (run as the seeding superuser, so the role-protection trigger allows it)
update public.profiles p set full_name = v.name, role = v.role::public.user_role
from (values
  ('00000000-0000-4000-a000-000000000001', 'Aura Admin', 'admin'),
  ('00000000-0000-4000-a000-000000000002', 'Lakshmi', 'merchant_owner'),
  ('00000000-0000-4000-a000-000000000003', 'Senthil', 'merchant_manager'),
  ('00000000-0000-4000-a000-000000000004', 'Farhan', 'merchant_owner'),
  ('00000000-0000-4000-a000-000000000011', 'Murugan', 'rider'),
  ('00000000-0000-4000-a000-000000000012', 'Karthik', 'rider'),
  ('00000000-0000-4000-a000-000000000013', 'Selvam', 'rider'),
  ('00000000-0000-4000-a000-000000000014', 'Ravi', 'rider'),
  ('00000000-0000-4000-a000-000000000021', 'Priya', 'customer'),
  ('00000000-0000-4000-a000-000000000022', 'Arun', 'customer')
) as v(id, name, role)
where p.id = v.id::uuid;

-- ---------------------------------------------------------------------
-- Brands and outlets
-- ---------------------------------------------------------------------
insert into public.brands (id, name, commission_pct, status) values
  ('00000000-0000-4000-b000-000000000001', 'Amudham Tiffin Centre', 15.00, 'active'),
  ('00000000-0000-4000-b000-000000000002', 'Thendral Chettinad Kitchen', 18.00, 'active')
on conflict (id) do nothing;

insert into public.outlets (id, brand_id, name, address, phone, location, delivery_radius_m, min_order_value, status) values
  ('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-b000-000000000001', 'Amudham — Anna Nagar',
   '2nd Avenue, Anna Nagar, Chennai 600040', '914400000001',
   extensions.st_setsrid(extensions.st_makepoint(80.2101, 13.0850), 4326)::extensions.geography, 5000, 100, 'active'),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-b000-000000000001', 'Amudham — T. Nagar',
   'Usman Road, T. Nagar, Chennai 600017', '914400000002',
   extensions.st_setsrid(extensions.st_makepoint(80.2341, 13.0418), 4326)::extensions.geography, 4000, 100, 'active'),
  ('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-b000-000000000002', 'Thendral — Velachery',
   '100 Feet Road, Velachery, Chennai 600042', '914400000003',
   extensions.st_setsrid(extensions.st_makepoint(80.2180, 12.9815), 4326)::extensions.geography, 8000, 150, 'active')
on conflict (id) do nothing;

-- Hours (0 = Sunday). Amudham 06:30–22:30 daily; Thendral 11:00–23:00 daily.
insert into public.outlet_hours (outlet_id, weekday, opens_at, closes_at)
select o.id::uuid, d, o.opens::time, o.closes::time
from (values
  ('00000000-0000-4000-c000-000000000001', '06:30', '22:30'),
  ('00000000-0000-4000-c000-000000000002', '06:30', '22:30'),
  ('00000000-0000-4000-c000-000000000003', '11:00', '23:00')
) as o(id, opens, closes)
cross join generate_series(0, 6) d
on conflict do nothing;

-- Merchant staff: owners (outlet NULL = all branches), manager mapped to T. Nagar only
insert into public.merchant_staff (id, user_id, brand_id, outlet_id) values
  ('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-b000-000000000001', null),
  ('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-a000-000000000003', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-c000-000000000002'),
  ('00000000-0000-4000-e000-000000000003', '00000000-0000-4000-a000-000000000004', '00000000-0000-4000-b000-000000000002', null)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------
insert into public.categories (id, brand_id, name, sort_order) values
  ('00000000-0000-4000-d100-000000000001', '00000000-0000-4000-b000-000000000001', 'Tiffin', 1),
  ('00000000-0000-4000-d100-000000000002', '00000000-0000-4000-b000-000000000001', 'Meals', 2),
  ('00000000-0000-4000-d100-000000000003', '00000000-0000-4000-b000-000000000001', 'Chaats & Drinks', 3),
  ('00000000-0000-4000-d100-000000000004', '00000000-0000-4000-b000-000000000001', 'Sweets', 4),
  ('00000000-0000-4000-d100-000000000011', '00000000-0000-4000-b000-000000000002', 'Biryani', 1),
  ('00000000-0000-4000-d100-000000000012', '00000000-0000-4000-b000-000000000002', 'Chettinad Specials', 2),
  ('00000000-0000-4000-d100-000000000013', '00000000-0000-4000-b000-000000000002', 'Parotta & Breads', 3),
  ('00000000-0000-4000-d100-000000000014', '00000000-0000-4000-b000-000000000002', 'Meals', 4)
on conflict (id) do nothing;

insert into public.items (id, brand_id, category_id, name, description, base_price, is_veg, sort_order) values
  -- Amudham (veg)
  ('00000000-0000-4000-d200-000000000001', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000001', 'Ghee Roast Dosa', 'Crisp golden dosa roasted in pure ghee, with sambar and 3 chutneys.', 110, true, 1),
  ('00000000-0000-4000-d200-000000000002', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000001', 'Idli Vada Combo', '2 soft idlis and 1 medu vada with sambar and chutney.', 80, true, 2),
  ('00000000-0000-4000-d200-000000000003', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000001', 'Masala Dosa', 'Dosa filled with spiced potato masala.', 95, true, 3),
  ('00000000-0000-4000-d200-000000000004', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000001', 'Ven Pongal', 'Rice and moong dal with pepper, cumin and ghee.', 75, true, 4),
  ('00000000-0000-4000-d200-000000000005', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000002', 'South Indian Meals', 'Rice, sambar, rasam, kootu, poriyal, curd, appalam, payasam.', 160, true, 1),
  ('00000000-0000-4000-d200-000000000006', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000003', 'Masala Puri', 'Crushed puri with peas masala, onion and sev.', 60, true, 1),
  ('00000000-0000-4000-d200-000000000007', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000003', 'Filter Coffee', 'Traditional degree coffee.', 35, true, 2),
  ('00000000-0000-4000-d200-000000000008', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000003', 'Rose Milk', 'Chilled milk with rose syrup.', 50, true, 3),
  ('00000000-0000-4000-d200-000000000009', '00000000-0000-4000-b000-000000000001', '00000000-0000-4000-d100-000000000004', 'Kesari', 'Semolina sweet with ghee, cashew and raisins.', 45, true, 1),
  -- Thendral
  ('00000000-0000-4000-d200-000000000011', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000011', 'Chettinad Chicken Biryani', 'Seeraga samba rice, Chettinad spices, raita and brinjal curry.', 240, false, 1),
  ('00000000-0000-4000-d200-000000000012', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000011', 'Mutton Biryani', 'Tender mutton dum biryani.', 320, false, 2),
  ('00000000-0000-4000-d200-000000000013', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000011', 'Veg Biryani', 'Mixed vegetable biryani with raita.', 180, true, 3),
  ('00000000-0000-4000-d200-000000000014', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000012', 'Chicken Chettinad', 'Fiery Chettinad chicken curry.', 260, false, 1),
  ('00000000-0000-4000-d200-000000000015', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000012', 'Mutton Chukka', 'Dry roasted mutton with pepper and curry leaves.', 300, false, 2),
  ('00000000-0000-4000-d200-000000000016', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000013', 'Parotta (2 pcs)', 'Flaky layered parotta with salna.', 60, true, 1),
  ('00000000-0000-4000-d200-000000000017', '00000000-0000-4000-b000-000000000002', '00000000-0000-4000-d100-000000000014', 'Chettinad Non-Veg Meals', 'Rice, chicken kuzhambu, fish fry, rasam, curd.', 280, false, 1)
on conflict (id) do nothing;

insert into public.item_variants (id, item_id, name, price_delta) values
  ('00000000-0000-4000-d300-000000000001', '00000000-0000-4000-d200-000000000001', 'Regular', 0),
  ('00000000-0000-4000-d300-000000000002', '00000000-0000-4000-d200-000000000001', 'Family (2 ft)', 90),
  ('00000000-0000-4000-d300-000000000011', '00000000-0000-4000-d200-000000000011', 'Half', 0),
  ('00000000-0000-4000-d300-000000000012', '00000000-0000-4000-d200-000000000011', 'Full', 140),
  ('00000000-0000-4000-d300-000000000013', '00000000-0000-4000-d200-000000000012', 'Half', 0),
  ('00000000-0000-4000-d300-000000000014', '00000000-0000-4000-d200-000000000012', 'Full', 180)
on conflict (id) do nothing;

insert into public.addon_groups (id, item_id, name, min_select, max_select) values
  ('00000000-0000-4000-d400-000000000001', '00000000-0000-4000-d200-000000000001', 'Add-ons', 0, 3),
  ('00000000-0000-4000-d400-000000000002', '00000000-0000-4000-d200-000000000011', 'Extras', 0, 2)
on conflict (id) do nothing;

insert into public.addons (id, group_id, name, price) values
  ('00000000-0000-4000-d500-000000000001', '00000000-0000-4000-d400-000000000001', 'Extra ghee', 20),
  ('00000000-0000-4000-d500-000000000002', '00000000-0000-4000-d400-000000000001', 'Podi', 15),
  ('00000000-0000-4000-d500-000000000003', '00000000-0000-4000-d400-000000000001', 'Extra sambar', 10),
  ('00000000-0000-4000-d500-000000000011', '00000000-0000-4000-d400-000000000002', 'Boiled egg', 15),
  ('00000000-0000-4000-d500-000000000012', '00000000-0000-4000-d400-000000000002', 'Extra raita', 10)
on conflict (id) do nothing;

-- T. Nagar charges a little more for the meals and is out of Rose Milk
insert into public.outlet_item_overrides (outlet_id, item_id, price, in_stock) values
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-d200-000000000005', 170, true),
  ('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-d200-000000000008', null, false)
on conflict do nothing;

-- ---------------------------------------------------------------------
-- Riders (restaurant-owned) and branch mapping
-- ---------------------------------------------------------------------
insert into public.riders (id, brand_id, full_name, phone, vehicle_number, status, bg_verified_by, bg_verified_at, is_online, created_by) values
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-b000-000000000001', 'Murugan', '919000000011', 'TN 01 AB 1234', 'active',
   '00000000-0000-4000-a000-000000000002', now() - interval '10 days', true, '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-a000-000000000012', '00000000-0000-4000-b000-000000000001', 'Karthik', '919000000012', 'TN 02 CD 5678', 'active',
   '00000000-0000-4000-a000-000000000002', now() - interval '8 days', true, '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-a000-000000000013', '00000000-0000-4000-b000-000000000001', 'Selvam', '919000000013', 'TN 09 EF 9012', 'draft',
   null, null, false, '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-a000-000000000014', '00000000-0000-4000-b000-000000000002', 'Ravi', '919000000014', 'TN 22 GH 3456', 'active',
   '00000000-0000-4000-a000-000000000004', now() - interval '5 days', true, '00000000-0000-4000-a000-000000000004')
on conflict (id) do nothing;

insert into public.rider_outlets (rider_id, outlet_id) values
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-c000-000000000001'),
  ('00000000-0000-4000-a000-000000000011', '00000000-0000-4000-c000-000000000002'),
  ('00000000-0000-4000-a000-000000000012', '00000000-0000-4000-c000-000000000001'),
  ('00000000-0000-4000-a000-000000000013', '00000000-0000-4000-c000-000000000002'),
  ('00000000-0000-4000-a000-000000000014', '00000000-0000-4000-c000-000000000003')
on conflict do nothing;

-- Document records only (no real files). Paths follow {brand}/{rider}/{type}-{ts}.{ext}
insert into public.rider_documents (id, rider_id, doc_type, file_path, uploaded_by) values
  ('00000000-0000-4000-f100-000000000001', '00000000-0000-4000-a000-000000000011', 'driving_licence',
   '00000000-0000-4000-b000-000000000001/00000000-0000-4000-a000-000000000011/driving_licence-1.jpg', '00000000-0000-4000-a000-000000000002'),
  ('00000000-0000-4000-f100-000000000002', '00000000-0000-4000-a000-000000000011', 'vehicle_rc',
   '00000000-0000-4000-b000-000000000001/00000000-0000-4000-a000-000000000011/vehicle_rc-1.jpg', '00000000-0000-4000-a000-000000000002')
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Customers' addresses
-- ---------------------------------------------------------------------
insert into public.addresses (id, user_id, label, line1, landmark, city, pincode, location, is_default) values
  ('00000000-0000-4000-f200-000000000001', '00000000-0000-4000-a000-000000000021', 'Home', '14, 4th Main Road, Anna Nagar West', 'Near Tower Park', 'Chennai', '600040',
   extensions.st_setsrid(extensions.st_makepoint(80.2015, 13.0905), 4326)::extensions.geography, true),
  ('00000000-0000-4000-f200-000000000002', '00000000-0000-4000-a000-000000000022', 'Home', '7, Thyagaraya Road, T. Nagar', 'Opp. Pondy Bazaar', 'Chennai', '600017',
   extensions.st_setsrid(extensions.st_makepoint(80.2370, 13.0400), 4326)::extensions.geography, true)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------
-- Sample orders (amounts as the server pricing function will compute them)
--   O1  Priya @ Amudham Anna Nagar — picked up by Murugan (active)
--   O2  Arun  @ Amudham T. Nagar   — delivered by Murugan yesterday
--   O3  Arun  @ Thendral Velachery — just placed, waiting for acceptance
-- ---------------------------------------------------------------------
insert into public.orders (id, customer_id, outlet_id, rider_id, status, delivery_location, address_snapshot, customer_phone,
                           item_total, delivery_fee, platform_fee, tax_total, grand_total, commission_amount,
                           placed_at, accepted_at, ready_at, picked_up_at, delivered_at, closed_at) values
  ('00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000021', '00000000-0000-4000-c000-000000000001',
   '00000000-0000-4000-a000-000000000011', 'picked_up',
   extensions.st_setsrid(extensions.st_makepoint(80.2015, 13.0905), 4326)::extensions.geography,
   '{"label":"Home","line1":"14, 4th Main Road, Anna Nagar West","landmark":"Near Tower Park","city":"Chennai","pincode":"600040"}',
   '919000000021', 325.00, 30.00, 5.00, 16.25, 376.25, 48.75,
   now() - interval '25 minutes', now() - interval '23 minutes', now() - interval '10 minutes', now() - interval '6 minutes', null, null),
  ('00000000-0000-4000-f300-000000000002', '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000002',
   '00000000-0000-4000-a000-000000000011', 'delivered',
   extensions.st_setsrid(extensions.st_makepoint(80.2370, 13.0400), 4326)::extensions.geography,
   '{"label":"Home","line1":"7, Thyagaraya Road, T. Nagar","landmark":"Opp. Pondy Bazaar","city":"Chennai","pincode":"600017"}',
   '919000000022', 170.00, 30.00, 5.00, 8.50, 213.50, 25.50,
   now() - interval '1 day 1 hour', now() - interval '1 day 58 minutes', now() - interval '1 day 45 minutes',
   now() - interval '1 day 40 minutes', now() - interval '1 day 22 minutes', now() - interval '1 day 22 minutes'),
  ('00000000-0000-4000-f300-000000000003', '00000000-0000-4000-a000-000000000022', '00000000-0000-4000-c000-000000000003',
   null, 'placed',
   extensions.st_setsrid(extensions.st_makepoint(80.2370, 13.0400), 4326)::extensions.geography,
   '{"label":"Home","line1":"7, Thyagaraya Road, T. Nagar","landmark":"Opp. Pondy Bazaar","city":"Chennai","pincode":"600017"}',
   '919000000022', 380.00, 46.00, 5.00, 19.00, 450.00, 68.40,
   now() - interval '1 minute', null, null, null, null, null)
on conflict (id) do nothing;

insert into public.order_items (id, order_id, item_id, name, variant_name, addons, unit_price, quantity, line_total) values
  ('00000000-0000-4000-f400-000000000001', '00000000-0000-4000-f300-000000000001', '00000000-0000-4000-d200-000000000001',
   'Ghee Roast Dosa', 'Regular', '[{"name":"Extra ghee","price":20}]', 130.00, 1, 130.00),
  ('00000000-0000-4000-f400-000000000002', '00000000-0000-4000-f300-000000000001', '00000000-0000-4000-d200-000000000002',
   'Idli Vada Combo', null, '[]', 80.00, 2, 160.00),
  ('00000000-0000-4000-f400-000000000003', '00000000-0000-4000-f300-000000000001', '00000000-0000-4000-d200-000000000007',
   'Filter Coffee', null, '[]', 35.00, 1, 35.00),
  ('00000000-0000-4000-f400-000000000004', '00000000-0000-4000-f300-000000000002', '00000000-0000-4000-d200-000000000005',
   'South Indian Meals', null, '[]', 170.00, 1, 170.00),
  ('00000000-0000-4000-f400-000000000005', '00000000-0000-4000-f300-000000000003', '00000000-0000-4000-d200-000000000011',
   'Chettinad Chicken Biryani', 'Full', '[]', 380.00, 1, 380.00)
on conflict (id) do nothing;

insert into public.order_status_events (order_id, from_status, to_status, actor_id, created_at)
select v.order_id::uuid, v.from_s::public.order_status, v.to_s::public.order_status, v.actor::uuid, now() - v.ago::interval
from (values
  ('00000000-0000-4000-f300-000000000001', null,        'placed',    '00000000-0000-4000-a000-000000000021', '25 minutes'),
  ('00000000-0000-4000-f300-000000000001', 'placed',    'accepted',  '00000000-0000-4000-a000-000000000002', '23 minutes'),
  ('00000000-0000-4000-f300-000000000001', 'accepted',  'preparing', '00000000-0000-4000-a000-000000000002', '22 minutes'),
  ('00000000-0000-4000-f300-000000000001', 'preparing', 'ready',     '00000000-0000-4000-a000-000000000002', '10 minutes'),
  ('00000000-0000-4000-f300-000000000001', 'ready',     'picked_up', '00000000-0000-4000-a000-000000000011', '6 minutes'),
  ('00000000-0000-4000-f300-000000000002', null,        'placed',    '00000000-0000-4000-a000-000000000022', '1 day 1 hour'),
  ('00000000-0000-4000-f300-000000000002', 'placed',    'delivered', '00000000-0000-4000-a000-000000000011', '1 day 22 minutes'),
  ('00000000-0000-4000-f300-000000000003', null,        'placed',    '00000000-0000-4000-a000-000000000022', '1 minute')
) as v(order_id, from_s, to_s, actor, ago)
where not exists (select 1 from public.order_status_events e where e.order_id = v.order_id::uuid);

insert into public.delivery_assignments (id, order_id, rider_id, status, assigned_at, ack_deadline, acknowledged_at) values
  ('00000000-0000-4000-f500-000000000001', '00000000-0000-4000-f300-000000000001', '00000000-0000-4000-a000-000000000011',
   'acknowledged', now() - interval '23 minutes', now() - interval '22 minutes', now() - interval '22 minutes 30 seconds'),
  ('00000000-0000-4000-f500-000000000002', '00000000-0000-4000-f300-000000000002', '00000000-0000-4000-a000-000000000011',
   'completed', now() - interval '1 day 58 minutes', now() - interval '1 day 57 minutes', now() - interval '1 day 57 minutes 40 seconds')
on conflict (id) do nothing;

insert into public.payments (id, order_id, razorpay_order_id, razorpay_payment_id, amount, status) values
  ('00000000-0000-4000-f600-000000000001', '00000000-0000-4000-f300-000000000001', 'order_TEST000001', 'pay_TEST000001', 376.25, 'paid'),
  ('00000000-0000-4000-f600-000000000002', '00000000-0000-4000-f300-000000000002', 'order_TEST000002', 'pay_TEST000002', 213.50, 'paid'),
  ('00000000-0000-4000-f600-000000000003', '00000000-0000-4000-f300-000000000003', 'order_TEST000003', 'pay_TEST000003', 450.00, 'paid')
on conflict (id) do nothing;

-- Keep the round-robin pointer consistent with the last assignment
update public.outlets set rr_last_rider_id = '00000000-0000-4000-a000-000000000011'
where id = '00000000-0000-4000-c000-000000000001' and rr_last_rider_id is null;
