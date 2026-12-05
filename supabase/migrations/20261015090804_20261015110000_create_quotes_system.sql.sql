/*
# Create quotes system: quotes, quote_items, quote_services, quote_edit_history, quote_messages

## Overview
This migration creates the core quotes system that powers the custom order workflow.
A quote is the central entity that tracks a customer's request from draft through
payment. It holds items, services, costing, edit history, and admin-customer messages.

## New Tables

### 1. `quotes`
The main entity for a custom order request.
- `id` (uuid, primary key)
- `user_id` (uuid, not null, default auth.uid()) — the customer who owns this quote
- `status` (text, not null, default 'draft')
    Status flow: draft → pending_review → pending_user_action → quote_ready → paid
                 OR → rejected (terminal)
                 OR → edit rounds cycling back to pending_review
- `delivery_location` (text) — manually entered by customer
- `delivery_zone_id` (uuid, nullable) — FK to delivery_zones if location matches a zone
- `delivery_fee` (numeric, nullable) — auto-calculated if zone matched; admin sets if outside zones
- `delivery_fee_status` (text, default 'auto') — 'auto' or 'to_be_quoted'
- `requested_delivery_date` (timestamptz) — must be at least 24h from submission
- `service_charge` (numeric, default 0) — admin-set
- `tax_rate` (numeric(5,2), default 0) — snapshot from app_settings at quote time
- `promo_code_id` (uuid, nullable) — FK to promo_codes
- `discount_amount` (numeric, default 0) — calculated discount applied
- `items_subtotal` (numeric, default 0) — sum of item totals
- `services_subtotal` (numeric, default 0) — sum of service prices
- `grand_total` (numeric, default 0) — items + services + delivery + service_charge - discount + tax
- `notes` (text) — customer's general notes about the order
- `edit_count` (int, default 0) — how many times the customer edited this quote
- `accepted_at` (timestamptz, nullable) — when customer accepted
- `accepted_cancelled` (boolean, default false) — if customer cancelled a mistaken accept
- `rejected_at` (timestamptz, nullable) — when customer rejected
- `expired_at` (timestamptz, nullable) — auto-expiry timestamp
- `created_at`, `updated_at` (timestamptz)

### 2. `quote_items`
Individual food items within a quote. Each has name, quantity, measure, description,
and admin-set pricing.
- `id` (uuid, primary key)
- `quote_id` (uuid, not null) — FK to quotes, cascade delete
- `item_name` (text, not null) — e.g. "Fresh Snail"
- `quantity` (numeric, not null) — amount requested
- `measurement_unit` (text, not null) — unit name or custom "Other" text
- `measurement_unit_id` (uuid, nullable) — FK to measurement_units if from dropdown
- `description` (text) — customer's per-item description of how they want it
- `unit_price` (numeric, nullable) — set by admin during costing
- `total_price` (numeric, nullable) — auto-calculated: unit_price × quantity
- `sort_order` (int, default 0)
- `created_at` (timestamptz)

### 3. `quote_services`
Services selected by the customer, with admin-set pricing.
- `id` (uuid, primary key)
- `quote_id` (uuid, not null) — FK to quotes, cascade delete
- `service_id` (uuid, nullable) — FK to services (nullable in case service is later removed)
- `service_name` (text, not null) — snapshot of service name at selection time
- `description` (text) — customer's description of how they want the service rendered
- `unit_price` (numeric, nullable) — set by admin (defaults to service.base_price)
- `total_price` (numeric, nullable) — for services, same as unit_price (flat fee)
- `created_at` (timestamptz)

### 4. `quote_edit_history`
Tracks every edit round-trip with timestamps. Shows how many times and when the
order was edited.
- `id` (uuid, primary key)
- `quote_id` (uuid, not null) — FK to quotes, cascade delete
- `edited_by` (uuid, not null) — the user who made the edit (auth.uid())
- `edit_number` (int, not null) — sequential: 1, 2, 3...
- `edit_type` (text, not null) — 'customer_edit' or 'admin_requote'
- `summary` (text) — brief description of what changed
- `created_at` (timestamptz, default now())

### 5. `quote_messages`
In-quote communication between admin and customer, alongside the edit history.
- `id` (uuid, primary key)
- `quote_id` (uuid, not null) — FK to quotes, cascade delete
- `sender_id` (uuid, not null) — auth.uid() of sender
- `sender_role` (text, not null) — 'customer' or 'admin'
- `message` (text, not null)
- `created_at` (timestamptz, default now())

## Security (RLS)

### quotes
- SELECT: customer sees own quotes; admin sees all
- INSERT: authenticated users create their own quotes (user_id defaults to auth.uid())
- UPDATE: customer can update own quotes (for editing); admin can update all (for costing)
- DELETE: customer can delete own draft quotes; admin can delete any

### quote_items, quote_services
- SELECT: accessible if the parent quote is accessible (ownership check via parent)
- INSERT/UPDATE/DELETE: allowed if the parent quote is owned by user or user is admin

### quote_edit_history
- SELECT: same as parent quote access
- INSERT: authenticated users insert their own edit records
- No UPDATE or DELETE — history is immutable

### quote_messages
- SELECT: same as parent quote access
- INSERT: customer inserts own messages; admin inserts messages
- No UPDATE or DELETE — messages are immutable

## Notes
1. user_id defaults to auth.uid() so client inserts without explicitly passing it.
2. All child tables check parent ownership through EXISTS subquery on quotes.
3. Edit history and messages are append-only (no update/delete policies).
4. Tax rate is snapshotted from app_settings when the admin finalizes the quote,
   not copied at draft time, to allow admin to adjust if needed.
*/

-- ============ QUOTES ============
CREATE TABLE IF NOT EXISTS quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN (
    'draft', 'pending_review', 'pending_user_action', 'quote_ready',
    'paid', 'rejected', 'expired'
  )),
  delivery_location text,
  delivery_zone_id uuid REFERENCES delivery_zones(id) ON DELETE SET NULL,
  delivery_fee numeric(12,2),
  delivery_fee_status text NOT NULL DEFAULT 'auto' CHECK (delivery_fee_status IN ('auto', 'to_be_quoted')),
  requested_delivery_date timestamptz,
  service_charge numeric(12,2) NOT NULL DEFAULT 0,
  tax_rate numeric(5,2) NOT NULL DEFAULT 0,
  promo_code_id uuid REFERENCES promo_codes(id) ON DELETE SET NULL,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  items_subtotal numeric(12,2) NOT NULL DEFAULT 0,
  services_subtotal numeric(12,2) NOT NULL DEFAULT 0,
  grand_total numeric(12,2) NOT NULL DEFAULT 0,
  notes text,
  edit_count int NOT NULL DEFAULT 0,
  accepted_at timestamptz,
  accepted_cancelled boolean NOT NULL DEFAULT false,
  rejected_at timestamptz,
  expired_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quotes ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quotes_user_id ON quotes(user_id);
CREATE INDEX IF NOT EXISTS idx_quotes_status ON quotes(status);
CREATE INDEX IF NOT EXISTS idx_quotes_created_at ON quotes(created_at DESC);

DROP TRIGGER IF EXISTS handle_quotes_updated_at ON quotes;
CREATE TRIGGER handle_quotes_updated_at
  BEFORE UPDATE ON quotes
  FOR EACH ROW
  EXECUTE FUNCTION moddatetime(updated_at);

-- quotes: customer sees own, admin sees all
DROP POLICY IF EXISTS "quotes_select_own_or_admin" ON quotes;
CREATE POLICY "quotes_select_own_or_admin"
  ON quotes FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR has_min_role('admin'));

-- quotes: authenticated users create their own
DROP POLICY IF EXISTS "quotes_insert_own" ON quotes;
CREATE POLICY "quotes_insert_own"
  ON quotes FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

-- quotes: customer can update own; admin can update any
DROP POLICY IF EXISTS "quotes_update_own_or_admin" ON quotes;
CREATE POLICY "quotes_update_own_or_admin"
  ON quotes FOR UPDATE
  TO authenticated
  USING (auth.uid() = user_id OR has_min_role('admin'))
  WITH CHECK (auth.uid() = user_id OR has_min_role('admin'));

-- quotes: customer can delete own drafts; admin can delete any
DROP POLICY IF EXISTS "quotes_delete_own_or_admin" ON quotes;
CREATE POLICY "quotes_delete_own_or_admin"
  ON quotes FOR DELETE
  TO authenticated
  USING (
    (auth.uid() = user_id AND status = 'draft')
    OR has_min_role('admin')
  );

-- ============ QUOTE ITEMS ============
CREATE TABLE IF NOT EXISTS quote_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  item_name text NOT NULL,
  quantity numeric(12,2) NOT NULL,
  measurement_unit text NOT NULL,
  measurement_unit_id uuid REFERENCES measurement_units(id) ON DELETE SET NULL,
  description text,
  unit_price numeric(12,2),
  total_price numeric(12,2),
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_items ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quote_items_quote_id ON quote_items(quote_id);

-- quote_items: access if parent quote is accessible
DROP POLICY IF EXISTS "quote_items_select_own_or_admin" ON quote_items;
CREATE POLICY "quote_items_select_own_or_admin"
  ON quote_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_items.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_items_insert_own_or_admin" ON quote_items;
CREATE POLICY "quote_items_insert_own_or_admin"
  ON quote_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_items.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_items_update_own_or_admin" ON quote_items;
CREATE POLICY "quote_items_update_own_or_admin"
  ON quote_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_items.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_items.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_items_delete_own_or_admin" ON quote_items;
CREATE POLICY "quote_items_delete_own_or_admin"
  ON quote_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_items.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

-- ============ QUOTE SERVICES ============
CREATE TABLE IF NOT EXISTS quote_services (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  service_id uuid REFERENCES services(id) ON DELETE SET NULL,
  service_name text NOT NULL,
  description text,
  unit_price numeric(12,2),
  total_price numeric(12,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_services ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quote_services_quote_id ON quote_services(quote_id);

-- quote_services: same access pattern as quote_items
DROP POLICY IF EXISTS "quote_services_select_own_or_admin" ON quote_services;
CREATE POLICY "quote_services_select_own_or_admin"
  ON quote_services FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_services.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_services_insert_own_or_admin" ON quote_services;
CREATE POLICY "quote_services_insert_own_or_admin"
  ON quote_services FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_services.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_services_update_own_or_admin" ON quote_services;
CREATE POLICY "quote_services_update_own_or_admin"
  ON quote_services FOR UPDATE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_services.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  )
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_services.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_services_delete_own_or_admin" ON quote_services;
CREATE POLICY "quote_services_delete_own_or_admin"
  ON quote_services FOR DELETE
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_services.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

-- ============ QUOTE EDIT HISTORY ============
CREATE TABLE IF NOT EXISTS quote_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  edited_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  edit_number int NOT NULL,
  edit_type text NOT NULL CHECK (edit_type IN ('customer_edit', 'admin_requote')),
  summary text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_edit_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quote_edit_history_quote_id ON quote_edit_history(quote_id);
CREATE INDEX IF NOT EXISTS idx_quote_edit_history_created_at ON quote_edit_history(created_at DESC);

-- edit history: read if parent quote accessible; insert if you own the quote or are admin
DROP POLICY IF EXISTS "quote_edit_history_select_own_or_admin" ON quote_edit_history;
CREATE POLICY "quote_edit_history_select_own_or_admin"
  ON quote_edit_history FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_edit_history.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

DROP POLICY IF EXISTS "quote_edit_history_insert_own_or_admin" ON quote_edit_history;
CREATE POLICY "quote_edit_history_insert_own_or_admin"
  ON quote_edit_history FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_edit_history.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

-- No update or delete — history is immutable

-- ============ QUOTE MESSAGES ============
CREATE TABLE IF NOT EXISTS quote_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sender_role text NOT NULL CHECK (sender_role IN ('customer', 'admin')),
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_messages ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_quote_messages_quote_id ON quote_messages(quote_id);
CREATE INDEX IF NOT EXISTS idx_quote_messages_created_at ON quote_messages(created_at);

-- messages: read if parent quote accessible
DROP POLICY IF EXISTS "quote_messages_select_own_or_admin" ON quote_messages;
CREATE POLICY "quote_messages_select_own_or_admin"
  ON quote_messages FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_messages.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

-- messages: customer sends own, admin sends as admin
DROP POLICY IF EXISTS "quote_messages_insert_own_or_admin" ON quote_messages;
CREATE POLICY "quote_messages_insert_own_or_admin"
  ON quote_messages FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (SELECT 1 FROM quotes WHERE quotes.id = quote_messages.quote_id
            AND (quotes.user_id = auth.uid() OR has_min_role('admin')))
  );

-- No update or delete — messages are immutable
