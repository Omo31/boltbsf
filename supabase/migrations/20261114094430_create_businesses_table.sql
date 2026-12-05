/*
# Create businesses table

1. New Tables
- `businesses`
  - `id` (uuid, primary key)
  - `name` (text, required) - display name of the business
  - `owner_id` (uuid, required) - the signed-in user who owns the business; links to the user account and cannot be changed later
  - `status` (text, default 'active') - 'active' or 'suspended'; only the platform owner can change it (wired up in a later step)
  - `tax_rate` (numeric, default 0) - per-business tax rate
  - `service_charge` (numeric, default 0) - per-business service charge
  - `currency` (text, default 'NGN') - per-business currency code
  - `quote_expiry_days` (integer, default 7) - how many days a quote stays valid
  - `created_at`, `updated_at` (timestamps)

2. Security
- Row level security enabled.
- Owners can read their own business and create a business for themselves.
- Owners can edit name and settings, but not owner or status.
- The platform owner (super_admin) can read every business.
- No delete access for anyone, so businesses are never removed by accident.

3. Notes
- Existing tables are not changed in this migration. Linking current data to a business happens in a later step.
- The migration is safe to re-run.
*/

CREATE TABLE IF NOT EXISTS businesses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  owner_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE RESTRICT,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended')),
  tax_rate numeric NOT NULL DEFAULT 0,
  service_charge numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'NGN',
  quote_expiry_days integer NOT NULL DEFAULT 7,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS businesses_owner_id_idx ON businesses (owner_id);

ALTER TABLE businesses ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON businesses FROM PUBLIC, anon;
GRANT SELECT ON businesses TO authenticated;
GRANT INSERT (name, owner_id, tax_rate, service_charge, currency, quote_expiry_days) ON businesses TO authenticated;
GRANT UPDATE (name, tax_rate, service_charge, currency, quote_expiry_days, updated_at) ON businesses TO authenticated;

DROP POLICY IF EXISTS "businesses_select_owner_or_platform_owner" ON businesses;
CREATE POLICY "businesses_select_owner_or_platform_owner" ON businesses FOR SELECT
TO authenticated
USING (
  owner_id = auth.uid()
  OR EXISTS (
    SELECT 1 FROM profiles WHERE profiles.id = auth.uid() AND profiles.role = 'super_admin'
  )
);

DROP POLICY IF EXISTS "businesses_insert_own" ON businesses;
CREATE POLICY "businesses_insert_own" ON businesses FOR INSERT
TO authenticated
WITH CHECK (owner_id = auth.uid());

DROP POLICY IF EXISTS "businesses_update_owner" ON businesses;
CREATE POLICY "businesses_update_owner" ON businesses FOR UPDATE
TO authenticated
USING (owner_id = auth.uid())
WITH CHECK (owner_id = auth.uid());
