export type UserRole = 'user' | 'admin' | 'super_admin'

export type AdminTabKey =
  | 'dashboards'
  | 'orders'
  | 'quotes'
  | 'users'
  | 'purchase_orders'
  | 'inventory'
  | 'accounting'
  | 'analytics'
  | 'notifications'
  | 'settings'

export interface AdminTab {
  key: AdminTabKey
  label: string
  icon: string
}

export const ALL_ADMIN_TABS: AdminTab[] = [
  { key: 'dashboards', label: 'Dashboards', icon: '\u25A3' },
  { key: 'orders', label: 'Orders', icon: '\u2708' },
  { key: 'quotes', label: 'Quotes', icon: '\u270D' },
  { key: 'users', label: 'Users', icon: '\u25CE' },
  { key: 'purchase_orders', label: 'Purchase Orders', icon: '\u2798' },
  { key: 'inventory', label: 'Inventory', icon: '\u25A4' },
  { key: 'accounting', label: 'Accounting', icon: '\u2764' },
  { key: 'analytics', label: 'Analytics', icon: '\u25C8' },
  { key: 'notifications', label: 'Notifications', icon: '\u266B' },
  { key: 'settings', label: 'Settings', icon: '\u2699' },
]

export interface UserAdminRole {
  id: string
  user_id: string
  role_key: AdminTabKey
  granted_by: string | null
  created_at: string
}

export interface Profile {
  id: string
  email: string
  display_name: string | null
  role: UserRole
  email_verified: boolean
  created_at: string
  updated_at: string
}

export interface AuthContextValue {
  user: { id: string; email: string } | null
  profile: Profile | null
  adminRoles: AdminTabKey[]
  loading: boolean
  emailVerified: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (email: string, password: string, displayName?: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
  refreshProfile: () => Promise<void>
  refreshAdminRoles: () => Promise<void>
  hasMinRole: (role: UserRole) => boolean
  hasAdminTab: (tabKey: AdminTabKey) => boolean
  isSuperAdmin: boolean
  canAccessAdmin: boolean
}
