/*
# Enable email verification flow

## Purpose
Since Supabase's `mailer_autoconfirm` is enabled (auto-confirms emails on signup),
this migration adds a database function that un-confirms a user's email right after
they sign up. This forces a verification email to be sent, and the user cannot
sign in until they click the link in that email.

## Changes
1. New function `unconfirm_own_email()` (SECURITY DEFINER)
   - Callable by any authenticated user
   - Sets `email_confirmed_at = NULL` for the calling user only (auth.uid())
   - Only works if the account was created within the last 10 minutes (prevents
     abuse where a verified user could lock themselves out)
   - Returns true on success, false if the window has expired

## Security
- SECURITY DEFINER so it can modify auth.users (which the client role cannot)
- Scoped to auth.uid() — a user can only un-confirm their own email
- 10-minute creation window prevents abuse
*/

CREATE OR REPLACE FUNCTION public.unconfirm_own_email()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = auth
AS $$
BEGIN
  -- Only allow un-confirming if the user was created within the last 10 minutes
  IF NOT EXISTS (
    SELECT 1 FROM auth.users
    WHERE id = auth.uid()
      AND created_at > now() - interval '10 minutes'
  ) THEN
    RETURN false;
  END IF;

  UPDATE auth.users
  SET email_confirmed_at = NULL
  WHERE id = auth.uid();

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.unconfirm_own_email() TO authenticated;
