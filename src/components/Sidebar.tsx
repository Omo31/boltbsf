import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

interface SidebarItem {
  label: string
  path: string
  icon: string
}

interface SidebarProps {
  items: SidebarItem[]
}

export function Sidebar({ items }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const { profile, signOut, user } = useAuth()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <aside className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''}`}>
      <div className="sidebar__header">
        {!collapsed && <span className="sidebar__brand">BeautifulSoup&Foods</span>}
        <button
          className="sidebar__toggle"
          onClick={() => setCollapsed((c) => !c)}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? '\u25B6' : '\u25C0'}
        </button>
      </div>

      <nav className="sidebar__nav">
        {items.map((item) => {
          const active = location.pathname === item.path
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`sidebar__link ${active ? 'sidebar__link--active' : ''}`}
              title={item.label}
            >
              <span className="sidebar__icon">{item.icon}</span>
              {!collapsed && <span className="sidebar__label">{item.label}</span>}
            </Link>
          )
        })}
      </nav>

      <div className="sidebar__footer">
        {!collapsed && user && (
          <div className="sidebar__user">
            <span className="sidebar__user-name">{profile?.display_name ?? profile?.email}</span>
            <span className="sidebar__user-role">{profile?.role.replace('_', ' ')}</span>
          </div>
        )}
        {!collapsed && !user && (
          <div className="sidebar__auth-links">
            <Link to="/login" className="sidebar__signout" style={{ textDecoration: 'none' }}>
              Sign in
            </Link>
          </div>
        )}
        {user && (
          <button className="sidebar__signout" onClick={handleSignOut} title="Sign out">
            {!collapsed ? 'Sign out' : '\u238B'}
          </button>
        )}
      </div>
    </aside>
  )
}
