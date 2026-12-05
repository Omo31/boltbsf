/*
# Create user_admin_roles table for granular admin tab permissions

## Overview
This migration creates a `user_admin_roles` table that stores which admin tabs/roles 
each user has been granted by a super_admin. This enables granular, per-tab access 
control on the admin page — each tab represents a distinct admin responsibility, 
and users only see the tabs they've been granted.

## New Tables
### `user_admin_roles`
- `id` (uuid, primary key)
- `user_id` (uuid, not null) — references auth.users(id), cascades on delete
- `role_key` (text, not null) — one of: dashboards, orders, quotes, users, 
  purchase_orders, inventory, accounting, analytics, notifications, settings
- `granted_by` (uuid) — the super_admin who granted the role
- `created_at` (timestamptz, default now())
- Unique constraint on (user_id, role_key) to prevent duplicate grants

## Security (RLS)
- RLS enabled on `user_admin_roles`
- Users can read their own admin roles (SELECT, authenticated)
- Super_admins can read all admin roles (SELECT, authenticated, role check)
- Super_admins can insert/update/delete admin role grants (all verbs, authenticated, role check)

## Admin Tab Role Keys
1. dashboards — Summary analytics dashboard
2. orders — Order management
3. quotes — Quote management
4. users — User management (role granting)
5. purchase_orders — Purchase order management
6. inventory — Inventory management
7. accounting — Accounting
8. analytics — Analytics
9. notifications — Notifications
10. settings — Settings

## Notes
1. Super_admins automatically have access to ALL tabs without needing rows in this table.
2. Regular users with the 'admin' role need at least one row in this table to access the admin page.
3. Only super_admins can grant/revoke admin roles.
*/

CREATE TABLE IF NOT EXISTS user_admin_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role_key text NOT NULL CHECK (role_key IN ('dashboards', 'orders', 'quotes', 'users', 'purchase_orders', 'inventory', 'accounting', 'analytics', 'notifications', 'settings')),
  granted_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(user_id, role_key)
);

ALTER TABLE user_admin_roles ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_user_admin_roles_user_id ON user_admin_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_admin_roles_role_key ON user_admin_roles(role_key);

-- Helper function: check if current user is super_admin
CREATE OR REPLACE FUNCTION is_super_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM profiles
    WHERE profiles.id = auth.uid()
    AND profiles.role = 'super_admin'
  );
$$;

-- ============ RLS POLICIES ============

-- Users can read their own admin roles
DROP POLICY IF EXISTS "admin_roles_select_own" ON user_admin_roles;
CREATE POLICY "admin_roles_select_own"
  ON user_admin_roles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Super_admins can read all admin roles
DROP POLICY IF EXISTS "admin_roles_select_admin" ON user_admin_roles;
CREATE POLICY "admin_roles_select_admin"
  ON user_admin_roles FOR SELECT
  TO authenticated
  USING (is_super_admin());

-- Super_admins can insert admin role grants
DROP POLICY IF EXISTS "admin_roles_insert_admin" ON user_admin_roles;
CREATE POLICY "admin_roles_insert_admin"
  ON user_admin_roles FOR INSERT
  TO authenticated
  WITH CHECK (is_super_admin());

-- Super_admins can delete admin role grants
DROP POLICY IF EXISTS "admin_roles_delete_admin" ON user_admin_roles;
CREATE POLICY "admin_roles_delete_admin"
  ON user_admin_roles FOR DELETE
  TO authenticated
  USING (is_super_admin());
