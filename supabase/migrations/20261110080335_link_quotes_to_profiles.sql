/*
# Link quotes to customer profiles

1. Purpose
- Lets the admin quotes tab load each customer's name and email alongside their quote.

2. Modified Tables
- `quotes`: adds a foreign key from `user_id` to `profiles(id)` named `quotes_user_profile_fkey`, with ON DELETE CASCADE so a removed profile removes its quotes, matching the existing account link.
- The existing link from `quotes.user_id` to the login accounts table is kept unchanged.

3. Security
- No changes to row level security, policies, or grants.

4. Important Notes
- Idempotent: the constraint is only added if it does not already exist.
- Every existing quote already has a matching profile, so no rows are rejected.
*/

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'quotes_user_profile_fkey'
  ) THEN
    ALTER TABLE quotes
      ADD CONSTRAINT quotes_user_profile_fkey
      FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
  END IF;
END $$;
