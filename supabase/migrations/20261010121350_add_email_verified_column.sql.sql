/*
# Add email_verified column to profiles

## Purpose
Since Supabase's mailer_autoconfirm is enabled (auto-confirms emails on signup),
we cannot rely on auth.users.email_confirmed_at for email verification. Instead,
we track verification status in a profiles column that we control.

## Changes
1. Add `email_verified` boolean column to `profiles` (default false)
2. Add a SECURITY DEFINER function `verify_own_email()` that sets
   email_verified = true for the calling user (auth.uid())
3. Grant execute to authenticated

## Security
- SECURITY DEFINER so the function can update profiles
- Scoped to auth.uid() — a user can only verify their own email
*/

ALTER TABLE profiles ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.verify_own_email()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE profiles
  SET email_verified = true
  WHERE id = auth.uid();
  RETURN FOUND;
END;
$$;

GRANT EXECUTE ON FUNCTION public.verify_own_email() TO authenticated;
