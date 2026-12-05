import type { ReactNode } from 'react'
import { Sidebar } from './Sidebar'
import { NotificationBell } from './NotificationBell'
import { ErrorBoundary } from './ErrorBoundary'

export interface SidebarItem {
  label: string
  path: string
  icon: string
}

interface AppLayoutProps {
  children: ReactNode
  items: SidebarItem[]
}

export function AppLayout({ children, items }: AppLayoutProps) {
  return (
    <div className="layout">
      <Sidebar items={items} />
      <div className="layout__content">
        <div className="topbar">
          <NotificationBell />
        </div>
        <main className="layout__main">
          <ErrorBoundary>{children}</ErrorBoundary>
        </main>
      </div>
    </div>
  )
}
