/*
# Tighten access grants on businesses table

1. Modified Tables
- `businesses`: removes the default full access that new tables receive for signed-in users (including delete and unrestricted updates).

2. Security
- Signed-in users can read businesses (row rules still limit which ones).
- Signed-in users can create a business only for themselves, setting its name and settings.
- Signed-in users can edit only name and settings. Owner and status cannot be changed from the app.
- Delete is not granted to anyone.

3. Notes
- Safe to re-run.
*/

REVOKE ALL ON businesses FROM authenticated;
GRANT SELECT ON businesses TO authenticated;
GRANT INSERT (name, owner_id, tax_rate, service_charge, currency, quote_expiry_days) ON businesses TO authenticated;
GRANT UPDATE (name, tax_rate, service_charge, currency, quote_expiry_days, updated_at) ON businesses TO authenticated;
