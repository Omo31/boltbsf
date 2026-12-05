import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { ALL_ADMIN_TABS, type AdminTabKey, type AdminTab } from '../../types/auth'

interface ProfileRow {
  id: string
  email: string
  display_name: string | null
  role: string
  created_at: string
}

interface UserWithRoles extends ProfileRow {
  adminRoleKeys: AdminTabKey[]
}

export function UserManagementPanel() {
  const { user, isSuperAdmin, refreshAdminRoles } = useAuth()
  const [users, setUsers] = useState<UserWithRoles[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    setError(null)

    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, email, display_name, role, created_at')
      .order('created_at', { ascending: false })

    if (profilesError) {
      setError(profilesError.message)
      setLoading(false)
      return
    }

    const { data: roles, error: rolesError } = await supabase
      .from('user_admin_roles')
      .select('user_id, role_key')

    if (rolesError) {
      setError(rolesError.message)
      setLoading(false)
      return
    }

    const rolesMap = new Map<string, AdminTabKey[]>()
    for (const r of roles ?? []) {
      const existing = rolesMap.get(r.user_id) ?? []
      existing.push(r.role_key as AdminTabKey)
      rolesMap.set(r.user_id, existing)
    }

    const combined: UserWithRoles[] = (profiles ?? []).map((p: ProfileRow) => ({
      ...p,
      adminRoleKeys: rolesMap.get(p.id) ?? [],
    }))

    setUsers(combined)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchUsers()
  }, [fetchUsers])

  const toggleRole = async (userId: string, roleKey: AdminTabKey, currentlyGranted: boolean) => {
    setUpdatingUserId(userId)
    setError(null)

    if (currentlyGranted) {
      const { error: delError } = await supabase
        .from('user_admin_roles')
        .delete()
        .eq('user_id', userId)
        .eq('role_key', roleKey)

      if (delError) {
        setError(delError.message)
        setUpdatingUserId(null)
        return
      }
    } else {
      const { error: insError } = await supabase
        .from('user_admin_roles')
        .insert({
          user_id: userId,
          role_key: roleKey,
          granted_by: user?.id ?? null,
        })

      if (insError) {
        setError(insError.message)
        setUpdatingUserId(null)
        return
      }
    }

    setUsers((prev) =>
      prev.map((u) => {
        if (u.id === userId) {
          const has = u.adminRoleKeys.includes(roleKey)
          return {
            ...u,
            adminRoleKeys: has
              ? u.adminRoleKeys.filter((k) => k !== roleKey)
              : [...u.adminRoleKeys, roleKey],
          }
        }
        return u
      })
    )

    if (userId === user?.id) {
      await refreshAdminRoles()
    }

    setUpdatingUserId(null)
  }

  const filteredUsers = users.filter((u) => {
    if (!searchQuery) return true
    const q = searchQuery.toLowerCase()
    return (
      u.email.toLowerCase().includes(q) ||
      (u.display_name?.toLowerCase().includes(q) ?? false)
    )
  })

  if (!isSuperAdmin) {
    return (
      <div className="tab-panel">
        <div className="tab-panel__empty">
          <p>You need super admin access to manage user roles.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="user-mgmt">
      <div className="user-mgmt__toolbar">
        <input
          className="user-mgmt__search"
          type="text"
          placeholder="Search by name or email..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {error && <p className="user-mgmt__error">{error}</p>}

      {loading ? (
        <div className="tab-panel__empty">
          <p>Loading users...</p>
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="tab-panel__empty">
          <p>No users found.</p>
        </div>
      ) : (
        <div className="user-table__wrap">
          <table className="user-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Admin Tab Access</th>
                <th>Joined</th>
              </tr>
            </thead>
            <tbody>
              {filteredUsers.map((u) => (
                <tr key={u.id} className={updatingUserId === u.id ? 'user-table__row--updating' : ''}>
                  <td className="user-table__name-cell">
                    {u.display_name ?? <span className="user-table__muted">Not set</span>}
                  </td>
                  <td className="user-table__email-cell">{u.email}</td>
                  <td>
                    <span className={`user-table__role-badge user-table__role-badge--${u.role}`}>
                      {u.role.replace('_', ' ')}
                    </span>
                  </td>
                  <td className="user-table__roles-cell">
                    {u.role === 'super_admin' ? (
                      <span className="user-table__superadmin-note">All tabs (super admin)</span>
                    ) : (
                      <div className="user-table__role-toggles">
                        {ALL_ADMIN_TABS.map((tab: AdminTab) => {
                          const granted = u.adminRoleKeys.includes(tab.key)
                          return (
                            <button
                              key={tab.key}
                              className={`role-chip ${granted ? 'role-chip--active' : ''}`}
                              onClick={() => toggleRole(u.id, tab.key, granted)}
                              disabled={updatingUserId === u.id}
                              title={granted ? `Revoke ${tab.label}` : `Grant ${tab.label}`}
                            >
                              <span className="role-chip__check">
                                {granted ? '\u2713' : '+'}
                              </span>
                              {tab.label}
                            </button>
                          )
                        })}
                      </div>
                    )}
                  </td>
                  <td className="user-table__date-cell">
                    {new Date(u.created_at).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
