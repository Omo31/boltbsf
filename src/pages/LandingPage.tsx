import { AppLayout } from '../components/AppLayout'
import { Tabs } from '../components/Tabs'
import { useAuth } from '../context/AuthContext'
import type { SidebarItem } from '../components/AppLayout'
import { CustomOrderForm } from '../components/CustomOrderForm'

function LandingPage() {
  const { user, profile, canAccessAdmin } = useAuth()

  const items: SidebarItem[] = [
    { label: 'Landing', path: '/', icon: '\u2302' },
  ]
  if (user) {
    items.push({ label: 'Profile', path: '/profile', icon: '\u25CE' })
  }
  if (canAccessAdmin && profile) {
    items.push({ label: 'Admin', path: '/admin', icon: '\u2699' })
  }

  return (
    <AppLayout items={items}>
      <div className="page">
        <div className="page__header">
          <h1 className="page__title">Landing Page</h1>
        </div>
        <Tabs
          items={[
            {
              key: 'custom-order',
              label: 'Custom Order',
              content: <CustomOrderForm />,
            },
            {
              key: 'products',
              label: 'Products',
              content: (
                <div className="tab-panel">
                  <div className="tab-panel__empty">
                    <p>Product content will appear here.</p>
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

export default LandingPage
