/*
# Create custom order lookup tables: services, measurement units, delivery zones, promo codes, app settings

## Overview
This migration creates the admin-managed lookup tables that power the custom order form
on the landing page. These tables are read by both anonymous visitors (filling out the
form) and authenticated users, but only admins can create, update, or delete entries.

## New Tables

### 1. `services`
Admin-managed services that appear as selectable options in the custom order form.
- `id` (uuid, primary key)
- `name` (text, not null) — e.g. "Gift Wrapping", "Home Delivery"
- `description` (text) — optional explanation of the service
- `base_price` (numeric, default 0) — default price, admin can override per-quote
- `is_active` (boolean, default true) — inactive services don't show on the form
- `sort_order` (int, default 0) — controls display order
- `created_at`, `updated_at` (timestamptz)

### 2. `measurement_units`
Admin-managed measurement units that populate the measure dropdown on each item line.
- `id` (uuid, primary key)
- `unit_name` (text, not null) — e.g. "kg", "pieces", "crates", "bags"
- `is_active` (boolean, default true)
- `sort_order` (int, default 0)
- `created_at` (timestamptz)

### 3. `delivery_zones`
Pre-set Lagos delivery zones with auto-calculated delivery fees.
- `id` (uuid, primary key)
- `zone_name` (text, not null) — e.g. "Lekki Phase 1", "Ikeja"
- `delivery_fee` (numeric, not null) — the fee for this zone
- `is_active` (boolean, default true)
- `sort_order` (int, default 0)
- `created_at` (timestamptz)

### 4. `promo_codes`
Discount codes that the admin can create and apply to quotes.
- `id` (uuid, primary key)
- `code` (text, unique, not null) — the code customers enter
- `description` (text) — admin's internal note
- `discount_type` (text, not null) — 'percentage' or 'flat'
- `discount_value` (numeric, not null) — percentage (e.g. 10) or flat amount (e.g. 2000)
- `max_uses` (int, nullable) — null = unlimited
- `use_count` (int, default 0) — tracks how many times used
- `expires_at` (timestamptz, nullable) — null = no expiry
- `is_active` (boolean, default true)
- `created_at` (timestamptz)

### 5. `app_settings`
Single-row table holding global configurable settings.
- `id` (int, primary key, always 1) — enforces single row
- `tax_rate` (numeric(5,2), default 0) — VAT percentage (e.g. 7.50)
- `quote_expiry_days` (int, default 7) — auto-expire unresponded quotes after N days
- `service_charge` (numeric(10,2), default 0) — default service charge
- `currency` (text, default 'NGN')
- `updated_at` (timestamptz)

## Security (RLS)

### services, measurement_units, delivery_zones
- SELECT: public (anon + authenticated) — visible on landing page form
- INSERT/UPDATE/DELETE: admin or higher only (authenticated, role check)

### promo_codes
- SELECT: authenticated only — must be logged in to use promo codes
- INSERT/UPDATE/DELETE: admin or higher only

### app_settings
- SELECT: public (anon + authenticated) — tax rate etc. visible on form
- UPDATE: admin or higher only
- No INSERT or DELETE (single seeded row)

## Seeded Data
- App settings row with defaults (tax 0%, expiry 7 days, service charge 0, NGN)
- A few sample measurement units (kg, pieces, crates, bags, dozens)
*/

-- ============ SERVICES ============
CREATE TABLE IF NOT EXISTS services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  base_price numeric(12,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE services ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_services_active_sort ON services(is_active, sort_order);

DROP TRIGGER IF EXISTS handle_services_updated_at ON services;
CREATE TRIGGER handle_services_updated_at
  BEFORE UPDATE ON services
  FOR EACH ROW
  EXECUTE FUNCTION moddatetime(updated_at);

-- services: public read, admin write
DROP POLICY IF EXISTS "services_select_public" ON services;
CREATE POLICY "services_select_public"
  ON services FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "services_insert_admin" ON services;
CREATE POLICY "services_insert_admin"
  ON services FOR INSERT
  TO authenticated WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "services_update_admin" ON services;
CREATE POLICY "services_update_admin"
  ON services FOR UPDATE
  TO authenticated USING (has_min_role('admin')) WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "services_delete_admin" ON services;
CREATE POLICY "services_delete_admin"
  ON services FOR DELETE
  TO authenticated USING (has_min_role('admin'));

-- ============ MEASUREMENT UNITS ============
CREATE TABLE IF NOT EXISTS measurement_units (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  unit_name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE measurement_units ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_measurement_units_active_sort ON measurement_units(is_active, sort_order);

-- measurement_units: public read, admin write
DROP POLICY IF EXISTS "measurement_units_select_public" ON measurement_units;
CREATE POLICY "measurement_units_select_public"
  ON measurement_units FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "measurement_units_insert_admin" ON measurement_units;
CREATE POLICY "measurement_units_insert_admin"
  ON measurement_units FOR INSERT
  TO authenticated WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "measurement_units_update_admin" ON measurement_units;
CREATE POLICY "measurement_units_update_admin"
  ON measurement_units FOR UPDATE
  TO authenticated USING (has_min_role('admin')) WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "measurement_units_delete_admin" ON measurement_units;
CREATE POLICY "measurement_units_delete_admin"
  ON measurement_units FOR DELETE
  TO authenticated USING (has_min_role('admin'));

-- ============ DELIVERY ZONES ============
CREATE TABLE IF NOT EXISTS delivery_zones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_name text NOT NULL,
  delivery_fee numeric(12,2) NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE delivery_zones ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_delivery_zones_active_sort ON delivery_zones(is_active, sort_order);

-- delivery_zones: public read, admin write
DROP POLICY IF EXISTS "delivery_zones_select_public" ON delivery_zones;
CREATE POLICY "delivery_zones_select_public"
  ON delivery_zones FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "delivery_zones_insert_admin" ON delivery_zones;
CREATE POLICY "delivery_zones_insert_admin"
  ON delivery_zones FOR INSERT
  TO authenticated WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "delivery_zones_update_admin" ON delivery_zones;
CREATE POLICY "delivery_zones_update_admin"
  ON delivery_zones FOR UPDATE
  TO authenticated USING (has_min_role('admin')) WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "delivery_zones_delete_admin" ON delivery_zones;
CREATE POLICY "delivery_zones_delete_admin"
  ON delivery_zones FOR DELETE
  TO authenticated USING (has_min_role('admin'));

-- ============ PROMO CODES ============
CREATE TABLE IF NOT EXISTS promo_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  description text,
  discount_type text NOT NULL CHECK (discount_type IN ('percentage', 'flat')),
  discount_value numeric(12,2) NOT NULL,
  max_uses int,
  use_count int NOT NULL DEFAULT 0,
  expires_at timestamptz,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE promo_codes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_promo_codes_code ON promo_codes(code);
CREATE INDEX IF NOT EXISTS idx_promo_codes_active ON promo_codes(is_active);

-- promo_codes: authenticated read (must be logged in), admin write
DROP POLICY IF EXISTS "promo_codes_select_authenticated" ON promo_codes;
CREATE POLICY "promo_codes_select_authenticated"
  ON promo_codes FOR SELECT
  TO authenticated USING (true);

DROP POLICY IF EXISTS "promo_codes_insert_admin" ON promo_codes;
CREATE POLICY "promo_codes_insert_admin"
  ON promo_codes FOR INSERT
  TO authenticated WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "promo_codes_update_admin" ON promo_codes;
CREATE POLICY "promo_codes_update_admin"
  ON promo_codes FOR UPDATE
  TO authenticated USING (has_min_role('admin')) WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "promo_codes_delete_admin" ON promo_codes;
CREATE POLICY "promo_codes_delete_admin"
  ON promo_codes FOR DELETE
  TO authenticated USING (has_min_role('admin'));

-- ============ APP SETTINGS ============
CREATE TABLE IF NOT EXISTS app_settings (
  id int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  quote_expiry_days int NOT NULL DEFAULT 7,
  service_charge numeric(10,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'NGN',
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS handle_app_settings_updated_at ON app_settings;
CREATE TRIGGER handle_app_settings_updated_at
  BEFORE UPDATE ON app_settings
  FOR EACH ROW
  EXECUTE FUNCTION moddatetime(updated_at);

-- Seed the single settings row
INSERT INTO app_settings (id) VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- app_settings: public read, admin update only, no insert/delete
DROP POLICY IF EXISTS "app_settings_select_public" ON app_settings;
CREATE POLICY "app_settings_select_public"
  ON app_settings FOR SELECT
  TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "app_settings_update_admin" ON app_settings;
CREATE POLICY "app_settings_update_admin"
  ON app_settings FOR UPDATE
  TO authenticated USING (has_min_role('admin')) WITH CHECK (has_min_role('admin'));

-- ============ SEED MEASUREMENT UNITS ============
INSERT INTO measurement_units (unit_name, sort_order) VALUES
  ('kg', 1),
  ('pieces', 2),
  ('crates', 3),
  ('bags', 4),
  ('dozens', 5)
ON CONFLICT DO NOTHING;
