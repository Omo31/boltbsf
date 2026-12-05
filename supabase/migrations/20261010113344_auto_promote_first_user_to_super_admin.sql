/*
# Auto-promote first user to super_admin

## Overview
This migration creates a trigger that automatically sets the first user who 
registers in the app to the 'super_admin' role. All subsequent users get 
the default 'user' role. This ensures the app owner gets full admin access 
without any manual database intervention.

## How it works
1. A trigger function checks if the profiles table is empty when a new row is inserted.
2. If empty (no users exist yet), the new user's role is set to 'super_admin'.
3. If users already exist, the role stays as the default 'user'.
4. The trigger fires BEFORE INSERT on the profiles table.

## Security
- The trigger function is SECURITY DEFINER so it can read the profiles table 
  regardless of RLS policies during the insert.
- Only the very first signup gets super_admin; every signup after that is a regular user.
*/

CREATE OR REPLACE FUNCTION auto_promote_first_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_count integer;
BEGIN
  SELECT count(*) INTO user_count FROM profiles;
  IF user_count = 0 THEN
    NEW.role := 'super_admin';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_auto_promote_first_user ON profiles;
CREATE TRIGGER trigger_auto_promote_first_user
  BEFORE INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION auto_promote_first_user();
