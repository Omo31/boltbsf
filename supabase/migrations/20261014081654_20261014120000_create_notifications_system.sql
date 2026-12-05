/*
# Create notifications system with auto-triggers

## Overview
This migration creates a `notifications` table that stores both user-facing and
admin-facing notifications. Database triggers automatically generate notifications
when key events happen (new user signup, email verification), so no manual
client-side code is needed to create them.

## New Tables
### `notifications`
- `id` (uuid, primary key)
- `user_id` (uuid, nullable) — the recipient user. NULL for admin-broadcast notifications.
- `is_admin_notification` (boolean, default false) — if true, visible to all admin/super_admin users
- `type` (text, not null) — notification category: 'welcome', 'new_user_signup', 'user_verified'
- `title` (text, not null) — short heading
- `message` (text, not null) — body text
- `read` (boolean, default false) — whether the user has marked it as read
- `created_at` (timestamptz, default now())

## Triggers
1. `notify_admin_on_user_signup` — AFTER INSERT on profiles: creates an admin
   notification that a new user has signed up (includes their email and display name).
2. `notify_user_welcome_and_admin_verified` — AFTER UPDATE on profiles when
   `email_verified` changes from false to true: creates a welcome notification
   for the user AND an admin notification that the user is now verified.

Both triggers use SECURITY DEFINER functions so they can INSERT into the
notifications table regardless of RLS (clients cannot insert directly).

## Security (RLS)
- RLS enabled on `notifications`
- SELECT: a user can see their own notifications (user_id = auth.uid()) OR
  admin-broadcast notifications if they have admin role or higher
- UPDATE: a user can mark their own notifications as read; admins can mark
  admin-broadcast notifications as read
- INSERT / DELETE: blocked at the policy level — only triggers (SECURITY DEFINER)
  create notifications. No client can insert or delete.

## Important Notes
1. The trigger functions run with elevated privileges (SECURITY DEFINER) so they
   bypass RLS to insert notification rows.
2. Admin notifications use `is_admin_notification = true` with `user_id = NULL`.
3. A helper function `is_admin_or_higher()` checks if the current user has role
   'admin' or 'super_admin'.
*/

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,
  is_admin_notification boolean NOT NULL DEFAULT false,
  type text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id) WHERE is_admin_notification = false;
CREATE INDEX IF NOT EXISTS idx_notifications_admin ON notifications(is_admin_notification) WHERE is_admin_notification = true;
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(read) WHERE read = false;

-- Helper: is the current user admin or super_admin?
CREATE OR REPLACE FUNCTION is_admin_or_higher()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role IN ('admin', 'super_admin')
  );
$$;

-- ============ RLS POLICIES ============

-- Users can see their own notifications; admins can also see admin-broadcast notifications
DROP POLICY IF EXISTS "notifications_select_own_or_admin" ON notifications;
CREATE POLICY "notifications_select_own_or_admin"
  ON notifications FOR SELECT
  TO authenticated
  USING (
    (user_id = auth.uid())
    OR (is_admin_notification = true AND is_admin_or_higher())
  );

-- Users can mark their own notifications as read; admins can mark admin-broadcast notifications as read
DROP POLICY IF EXISTS "notifications_update_own_or_admin" ON notifications;
CREATE POLICY "notifications_update_own_or_admin"
  ON notifications FOR UPDATE
  TO authenticated
  USING (
    (user_id = auth.uid())
    OR (is_admin_notification = true AND is_admin_or_higher())
  )
  WITH CHECK (
    (user_id = auth.uid())
    OR (is_admin_notification = true AND is_admin_or_higher())
  );

-- No INSERT or DELETE policies — only triggers create notifications

-- ============ TRIGGER FUNCTIONS ============

-- Trigger 1: Notify admins when a new user signs up (profile row created)
CREATE OR REPLACE FUNCTION notify_admin_on_user_signup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO notifications (is_admin_notification, type, title, message)
  VALUES (
    true,
    'new_user_signup',
    'New user signed up',
    COALESCE(NEW.display_name, NEW.email) || ' just created an account.'
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_admin_on_user_signup ON profiles;
CREATE TRIGGER trigger_notify_admin_on_user_signup
  AFTER INSERT ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION notify_admin_on_user_signup();

-- Trigger 2: When email_verified changes to true, notify the user (welcome) and admins
CREATE OR REPLACE FUNCTION notify_on_email_verified()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF OLD.email_verified = false AND NEW.email_verified = true THEN
    -- Welcome notification for the user
    INSERT INTO notifications (user_id, is_admin_notification, type, title, message)
    VALUES (
      NEW.id,
      false,
      'welcome',
      'Welcome to BeautifulSoup & Foods!',
      'Your email has been verified. You now have full access to your account.'
    );

    -- Admin notification that this user is now verified
    INSERT INTO notifications (is_admin_notification, type, title, message)
    VALUES (
      true,
      'user_verified',
      'User email verified',
      COALESCE(NEW.display_name, NEW.email) || ' has verified their email address.'
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trigger_notify_on_email_verified ON profiles;
CREATE TRIGGER trigger_notify_on_email_verified
  AFTER UPDATE OF email_verified ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION notify_on_email_verified();
