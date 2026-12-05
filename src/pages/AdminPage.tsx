import { AppLayout } from '../components/AppLayout'
import { Tabs } from '../components/Tabs'
import { useAuth } from '../context/AuthContext'
import { ALL_ADMIN_TABS, type AdminTab } from '../types/auth'
import type { SidebarItem } from '../components/AppLayout'
import { UserManagementPanel } from '../components/admin/UserManagementPanel'
import { SettingsPanel } from '../components/admin/SettingsPanel'
import { QuotesPanel } from '../components/admin/QuotesPanel'
import { NotificationList } from '../components/NotificationList'

function getSidebarItems(canSeeAdmin: boolean): SidebarItem[] {
  const items: SidebarItem[] = [
    { label: 'Landing', path: '/', icon: '\u2302' },
    { label: 'Profile', path: '/profile', icon: '\u25CE' },
  ]
  if (canSeeAdmin) {
    items.push({ label: 'Admin', path: '/admin', icon: '\u2699' })
  }
  return items
}

function EmptyPanel({ label }: { label: string }) {
  return (
    <div className="tab-panel">
      <div className="tab-panel__empty">
        <p>{label} content will appear here.</p>
      </div>
    </div>
  )
}

function AdminPage() {
  const { profile, isSuperAdmin, hasAdminTab, adminRoles } = useAuth()

  const visibleTabs: AdminTab[] = ALL_ADMIN_TABS.filter((tab) => hasAdminTab(tab.key))

  const tabItems = visibleTabs.map((tab) => ({
    key: tab.key,
    label: tab.label,
    content:
      tab.key === 'users' && isSuperAdmin ? (
        <UserManagementPanel />
      ) : tab.key === 'settings' && isSuperAdmin ? (
        <SettingsPanel />
      ) : tab.key === 'quotes' ? (
        <QuotesPanel />
      ) : tab.key === 'notifications' ? (
        <NotificationList adminOnly />
      ) : (
        <EmptyPanel label={tab.label} />
      ),
  }))

  const items = getSidebarItems(true)

  if (visibleTabs.length === 0) {
    return (
      <AppLayout items={items}>
        <div className="page">
          <div className="page__empty">
            <h1 className="page__title">Admin Dashboard</h1>
            <p className="page__subtitle">You do not have any admin tabs assigned yet.</p>
          </div>
        </div>
      </AppLayout>
    )
  }

  return (
    <AppLayout items={items}>
      <div className="page">
        <div className="page__header">
          <h1 className="page__title">Admin Dashboard</h1>
          {profile && (
            <p className="page__subtitle">
              {isSuperAdmin
                ? 'Super Admin — full access to all tabs'
                : `${adminRoles.length} tab${adminRoles.length !== 1 ? 's' : ''} assigned`}
            </p>
          )}
        </div>
        <Tabs items={tabItems} />
      </div>
    </AppLayout>
  )
}

export default AdminPage
