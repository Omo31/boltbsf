import { useState, useRef, useEffect } from 'react'
import { useNotifications } from '../hooks/useNotifications'

function formatTimeAgo(iso: string): string {
  const date = new Date(iso)
  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)

  if (seconds < 60) return 'just now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m ago`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d ago`
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function NotificationBell() {
  const { notifications, unreadCount, loading, markAsRead, markAllAsRead } =
    useNotifications()
  const [open, setOpen] = useState(false)
  const [pulse, setPulse] = useState(false)
  const dropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdown when clicking outside
  useEffect(() => {
    if (!open) return
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [open])

  // Trigger a pulse animation when unread count increases
  const prevCount = useRef(0)
  useEffect(() => {
    if (unreadCount > prevCount.current) {
      setPulse(true)
      const timer = setTimeout(() => setPulse(false), 600)
      return () => clearTimeout(timer)
    }
    prevCount.current = unreadCount
  }, [unreadCount])

  const handleMarkAllRead = async () => {
    await markAllAsRead()
  }

  const handleNotificationClick = async (id: string, isRead: boolean) => {
    if (!isRead) {
      await markAsRead(id)
    }
  }

  return (
    <div className="notif-bell" ref={dropdownRef}>
      <button
        className={`notif-bell__btn ${pulse ? 'notif-bell__btn--pulse' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-label={`Notifications${unreadCount > 0 ? ` (${unreadCount} unread)` : ''}`}
        aria-expanded={open}
      >
        <svg
          className="notif-bell__icon"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notif-bell__badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="notif-bell__dropdown">
          <div className="notif-bell__header">
            <span className="notif-bell__header-title">Notifications</span>
            {unreadCount > 0 && (
              <button
                className="notif-bell__mark-all"
                onClick={handleMarkAllRead}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="notif-bell__list">
            {loading ? (
              <div className="notif-bell__empty">
                <p>Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="notif-bell__empty">
                <p>No notifications yet.</p>
              </div>
            ) : (
              notifications.slice(0, 10).map((n) => (
                <button
                  key={n.id}
                  className={`notif-bell__item ${!n.read ? 'notif-bell__item--unread' : ''}`}
                  onClick={() => handleNotificationClick(n.id, n.read)}
                >
                  <div className="notif-bell__item-dot">
                    {!n.read && <span className="notif-bell__unread-dot" />}
                  </div>
                  <div className="notif-bell__item-body">
                    <div className="notif-bell__item-title">{n.title}</div>
                    <div className="notif-bell__item-message">{n.message}</div>
                    <div className="notif-bell__item-time">
                      {formatTimeAgo(n.created_at)}
                      {n.is_admin_notification && (
                        <span className="notif-bell__admin-tag"> Admin</span>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}
