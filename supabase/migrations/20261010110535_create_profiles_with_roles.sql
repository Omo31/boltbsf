/*
# Create profiles table with role-based access control

## Overview
This migration creates a `profiles` table that extends Supabase's built-in `auth.users` 
table with application-specific user data (display name, role). It establishes the 
foundation for RBAC (Role-Based Access Control) throughout the application.

## New Tables

### `profiles`
- `id` (uuid, primary key) — references `auth.users(id)`, cascades on delete
- `email` (text, not null) — copied from auth email for easy querying
- `display_name` (text) — optional display name shown in the UI
- `role` (text, not null, default 'user') — the user's role: 'user', 'admin', or 'super_admin'
- `created_at` (timestamptz, default now())
- `updated_at` (timestamptz, default now())

## Security (RLS)
- RLS enabled on `profiles`
- Users can read their own profile (SELECT, authenticated)
- Users can update their own profile but CANNOT change their role (UPDATE, authenticated, role excluded)
- Admins and super_admins can read all profiles (SELECT, authenticated, role check)
- Super_admins can update any profile including roles (UPDATE, authenticated, role check)

## Role Hierarchy
- `user` — standard user, can only see/edit their own profile
- `admin` — can view all profiles but cannot change roles
- `super_admin` — full access, can change any user's role

## Notes
1. The role column is protected at the policy level — users cannot escalate their own role.
2. A trigger updates `updated_at` automatically on row changes.
3. The `updated_at` trigger uses `moddatetime` extension for automatic timestamp updates.
*/

-- Enable moddatetime extension for automatic updated_at timestamps
CREATE EXTENSION IF NOT EXISTS moddatetime;

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  display_name text,
  role text NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin', 'super_admin')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- Index for role-based queries (useful for admin views)
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);

-- Trigger to auto-update updated_at
DROP TRIGGER IF EXISTS handle_profiles_updated_at ON profiles;
CREATE TRIGGER handle_profiles_updated_at
  BEFORE UPDATE ON profiles
  FOR EACH ROW
  EXECUTE FUNCTION moddatetime(updated_at);

-- Helper function: check if current user has a minimum role level
-- Returns true if the authenticated user's role is >= the specified level
-- Role hierarchy: user=1, admin=2, super_admin=3
CREATE OR REPLACE FUNCTION has_min_role(min_role text)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND (
      (min_role = 'user' AND profiles.role IN ('user', 'admin', 'super_admin'))
      OR (min_role = 'admin' AND profiles.role IN ('admin', 'super_admin'))
      OR (min_role = 'super_admin' AND profiles.role = 'super_admin')
    )
  );
$$;

-- ============ RLS POLICIES ============

-- Users can read their own profile
DROP POLICY IF EXISTS "profiles_select_own" ON profiles;
CREATE POLICY "profiles_select_own"
  ON profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Admins and super_admins can read all profiles
DROP POLICY IF EXISTS "profiles_select_admin" ON profiles;
CREATE POLICY "profiles_select_admin"
  ON profiles FOR SELECT
  TO authenticated
  USING (has_min_role('admin'));

-- Users can update their own profile (but NOT their role)
DROP POLICY IF EXISTS "profiles_update_own" ON profiles;
CREATE POLICY "profiles_update_own"
  ON profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND (
      -- If the role is unchanged, allow the update
      role = (SELECT profiles.role FROM profiles WHERE profiles.id = auth.uid())
      OR has_min_role('super_admin')
    )
  );

-- Super_admins can update any profile (including roles)
DROP POLICY IF EXISTS "profiles_update_admin" ON profiles;
CREATE POLICY "profiles_update_admin"
  ON profiles FOR UPDATE
  TO authenticated
  USING (has_min_role('super_admin'))
  WITH CHECK (has_min_role('super_admin'));

-- Users can insert their own profile row
DROP POLICY IF EXISTS "profiles_insert_own" ON profiles;
CREATE POLICY "profiles_insert_own"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- Super_admins can insert profiles for other users (e.g., syncing)
DROP POLICY IF EXISTS "profiles_insert_admin" ON profiles;
CREATE POLICY "profiles_insert_admin"
  ON profiles FOR INSERT
  TO authenticated
  WITH CHECK (has_min_role('super_admin'));

-- Users can delete their own profile
DROP POLICY IF EXISTS "profiles_delete_own" ON profiles;
CREATE POLICY "profiles_delete_own"
  ON profiles FOR DELETE
  TO authenticated
  USING (auth.uid() = id);

-- Super_admins can delete any profile
DROP POLICY IF EXISTS "profiles_delete_admin" ON profiles;
CREATE POLICY "profiles_delete_admin"
  ON profiles FOR DELETE
  TO authenticated
  USING (has_min_role('super_admin'));
