/*
# Create orders system: orders, order_status_history, transactions_ledger

## Overview
This migration creates the order management system that activates when a paid quote
converts to an order. It also creates the transactions ledger for financial tracking
and profit analysis.

## New Tables

### 1. `orders`
Created automatically when a quote is paid. The admin (Orders role) moves it through
status stages. The customer sees the same status progression.
- `id` (uuid, primary key)
- `quote_id` (uuid, not null, unique) — FK to quotes, one order per quote
- `user_id` (uuid, not null) — the customer
- `status` (text, not null, default 'pending')
    Flow: pending → processing → shipped → delivered
- `total_amount` (numeric, not null) — copied from quote.grand_total at creation
- `delivery_location` (text) — copied from quote
- `requested_delivery_date` (timestamptz) — copied from quote
- `payment_reference` (text) — Flutterwave transaction reference
- `paid_at` (timestamptz) — when payment was confirmed
- `delivered_at` (timestamptz, nullable) — set when status becomes 'delivered'
- `created_at`, `updated_at` (timestamptz)

### 2. `order_status_history`
Tracks every status change with timestamp and who made the change.
- `id` (uuid, primary key)
- `order_id` (uuid, not null) — FK to orders, cascade delete
- `previous_status` (text, nullable) — null for initial status
- `new_status` (text, not null)
- `changed_by` (uuid, not null) — auth.uid() of the admin who changed it
- `notes` (text) — optional note about the status change
- `created_at` (timestamptz, default now())

### 3. `transactions_ledger`
Financial ledger recording all income and expenses. Entries are created when orders
are delivered (income) or when expenses/purchase orders are recorded (expense).
- `id` (uuid, primary key)
- `type` (text, not null) — 'income' or 'expense'
- `source` (text, not null) — 'order', 'purchase_order', 'manual_expense', 'other'
- `reference_id` (uuid, nullable) — FK to the source record (order id, PO id, etc.)
- `amount` (numeric, not null) — positive for income, positive for expense (type distinguishes)
- `description` (text)
- `recorded_by` (uuid, nullable) — admin who recorded it (null for auto-generated)
- `created_at` (timestamptz, default now())

## Security (RLS)

### orders
- SELECT: customer sees own orders; admin sees all
- INSERT: admin only (orders are created by the system/admin when payment confirms)
- UPDATE: admin only (status changes)
- DELETE: admin only

### order_status_history
- SELECT: customer sees history of own orders; admin sees all
- INSERT: admin only
- No UPDATE or DELETE — history is immutable

### transactions_ledger
- SELECT: admin only — financial data is not visible to customers
- INSERT: admin only (or system-triggered)
- UPDATE/DELETE: admin only (for corrections)

## Notes
1. Orders link 1:1 to quotes via unique constraint on quote_id.
2. When an order reaches 'delivered' status, a ledger income entry should be
   created (this will be handled by application logic or a trigger in a future step).
3. The ledger is admin-only — customers never see financial data.
4. order_status_history is append-only, like quote_edit_history and quote_messages.
*/

-- ============ ORDERS ============
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id uuid NOT NULL UNIQUE REFERENCES quotes(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending', 'processing', 'shipped', 'delivered', 'cancelled'
  )),
  total_amount numeric(12,2) NOT NULL DEFAULT 0,
  delivery_location text,
  requested_delivery_date timestamptz,
  payment_reference text,
  paid_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE orders ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON orders(created_at DESC);

DROP TRIGGER IF EXISTS handle_orders_updated_at ON orders;
CREATE TRIGGER handle_orders_updated_at
  BEFORE UPDATE ON orders
  FOR EACH ROW
  EXECUTE FUNCTION moddatetime(updated_at);

-- orders: customer sees own, admin sees all
DROP POLICY IF EXISTS "orders_select_own_or_admin" ON orders;
CREATE POLICY "orders_select_own_or_admin"
  ON orders FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id OR has_min_role('admin'));

-- orders: admin only insert (system creates order on payment)
DROP POLICY IF EXISTS "orders_insert_admin" ON orders;
CREATE POLICY "orders_insert_admin"
  ON orders FOR INSERT
  TO authenticated
  WITH CHECK (has_min_role('admin'));

-- orders: admin only update (status changes)
DROP POLICY IF EXISTS "orders_update_admin" ON orders;
CREATE POLICY "orders_update_admin"
  ON orders FOR UPDATE
  TO authenticated
  USING (has_min_role('admin'))
  WITH CHECK (has_min_role('admin'));

-- orders: admin only delete
DROP POLICY IF EXISTS "orders_delete_admin" ON orders;
CREATE POLICY "orders_delete_admin"
  ON orders FOR DELETE
  TO authenticated
  USING (has_min_role('admin'));

-- ============ ORDER STATUS HISTORY ============
CREATE TABLE IF NOT EXISTS order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  previous_status text,
  new_status text NOT NULL,
  changed_by uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE order_status_history ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON order_status_history(order_id);
CREATE INDEX IF NOT EXISTS idx_order_status_history_created_at ON order_status_history(created_at DESC);

-- order_status_history: customer sees own order history, admin sees all
DROP POLICY IF EXISTS "order_status_history_select_own_or_admin" ON order_status_history;
CREATE POLICY "order_status_history_select_own_or_admin"
  ON order_status_history FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM orders WHERE orders.id = order_status_history.order_id
            AND (orders.user_id = auth.uid() OR has_min_role('admin')))
  );

-- order_status_history: admin only insert
DROP POLICY IF EXISTS "order_status_history_insert_admin" ON order_status_history;
CREATE POLICY "order_status_history_insert_admin"
  ON order_status_history FOR INSERT
  TO authenticated
  WITH CHECK (has_min_role('admin'));

-- No update or delete — history is immutable

-- ============ TRANSACTIONS LEDGER ============
CREATE TABLE IF NOT EXISTS transactions_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('income', 'expense')),
  source text NOT NULL CHECK (source IN ('order', 'purchase_order', 'manual_expense', 'other')),
  reference_id uuid,
  amount numeric(12,2) NOT NULL,
  description text,
  recorded_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE transactions_ledger ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_transactions_ledger_type ON transactions_ledger(type);
CREATE INDEX IF NOT EXISTS idx_transactions_ledger_source ON transactions_ledger(source);
CREATE INDEX IF NOT EXISTS idx_transactions_ledger_created_at ON transactions_ledger(created_at DESC);

-- transactions_ledger: admin only (financial data)
DROP POLICY IF EXISTS "transactions_ledger_select_admin" ON transactions_ledger;
CREATE POLICY "transactions_ledger_select_admin"
  ON transactions_ledger FOR SELECT
  TO authenticated
  USING (has_min_role('admin'));

DROP POLICY IF EXISTS "transactions_ledger_insert_admin" ON transactions_ledger;
CREATE POLICY "transactions_ledger_insert_admin"
  ON transactions_ledger FOR INSERT
  TO authenticated
  WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "transactions_ledger_update_admin" ON transactions_ledger;
CREATE POLICY "transactions_ledger_update_admin"
  ON transactions_ledger FOR UPDATE
  TO authenticated
  USING (has_min_role('admin'))
  WITH CHECK (has_min_role('admin'));

DROP POLICY IF EXISTS "transactions_ledger_delete_admin" ON transactions_ledger;
CREATE POLICY "transactions_ledger_delete_admin"
  ON transactions_ledger FOR DELETE
  TO authenticated
  USING (has_min_role('admin'));
