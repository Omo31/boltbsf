import { AppLayout } from '../components/AppLayout'
import { Tabs } from '../components/Tabs'
import { useAuth } from '../context/AuthContext'
import type { SidebarItem } from '../components/AppLayout'
import { NotificationList } from '../components/NotificationList'

function UserProfilePage() {
  const { profile, canAccessAdmin } = useAuth()

  const items: SidebarItem[] = [
    { label: 'Landing', path: '/', icon: '\u2302' },
    { label: 'Profile', path: '/profile', icon: '\u25CE' },
  ]
  if (canAccessAdmin && profile) {
    items.push({ label: 'Admin', path: '/admin', icon: '\u2699' })
  }

  return (
    <AppLayout items={items}>
      <div className="page">
        <div className="page__header">
          <h1 className="page__title">User Profile</h1>
        </div>
        <Tabs
          items={[
            {
              key: 'profile',
              label: 'Profile',
              content: (
                <div className="tab-panel">
                  {profile ? (
                    <div className="profile-card">
                      <div className="profile-card__row">
                        <span className="profile-card__label">Name</span>
                        <span className="profile-card__value">{profile.display_name ?? 'Not set'}</span>
                      </div>
                      <div className="profile-card__row">
                        <span className="profile-card__label">Email</span>
                        <span className="profile-card__value">{profile.email}</span>
                      </div>
                      <div className="profile-card__row">
                        <span className="profile-card__label">Role</span>
                        <span className="profile-card__value profile-card__role">{profile.role}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="tab-panel__empty">
                      <p>Loading profile...</p>
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: 'order-history',
              label: 'Order History',
              content: (
                <div className="tab-panel">
                  <div className="tab-panel__empty">
                    <p>Order history will appear here.</p>
                  </div>
                </div>
              ),
            },
            {
              key: 'notifications',
              label: 'Notifications',
              content: <NotificationList />,
            },
            {
              key: 'my-quotes',
              label: 'My Quotes',
              content: (
                <div className="tab-panel">
                  <div className="tab-panel__empty">
                    <p>My quotes will appear here.</p>
                  </div>
                </div>
              ),
            },
            {
              key: 'my-orders',
              label: 'My Orders',
              content: (
                <div className="tab-panel">
                  <div className="tab-panel__empty">
                    <p>My orders will appear here.</p>
                  </div>
                </div>
              ),
            },
          ]}
        />
      </div>
    </AppLayout>
  )
}

export default UserProfilePage
