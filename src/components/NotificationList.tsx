import { useNotifications } from '../hooks/useNotifications'

function formatTime(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

interface NotificationListProps {
  adminOnly?: boolean
}

export function NotificationList({ adminOnly }: NotificationListProps) {
  const { notifications, loading, error, markAsRead, markAllAsRead } =
    useNotifications()

  const visible = adminOnly
    ? notifications.filter((n) => n.is_admin_notification)
    : notifications.filter((n) => !n.is_admin_notification)

  const visibleUnread = visible.filter((n) => !n.read).length

  if (loading) {
    return (
      <div className="tab-panel">
        <div className="tab-panel__empty">
          <p>Loading notifications...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="tab-panel">
        <div className="notif-error">
          <p>{error}</p>
        </div>
      </div>
    )
  }

  return (
    <div className="tab-panel">
      <div className="notif-list">
        <div className="notif-list__header">
          <span className="notif-list__count">
            {visible.length} notification{visible.length !== 1 ? 's' : ''}
            {visibleUnread > 0 && ` (${visibleUnread} unread)`}
          </span>
          {visibleUnread > 0 && (
            <button className="notif-list__mark-all" onClick={markAllAsRead}>
              Mark all as read
            </button>
          )}
        </div>

        {visible.length === 0 ? (
          <div className="tab-panel__empty">
            <span className="notification-bell" aria-hidden="true">{'\uD83D\uDD14'}</span>
            <p>No notifications yet.</p>
          </div>
        ) : (
          <div className="notif-list__items">
            {visible.map((n) => (
              <div
                key={n.id}
                className={`notif-list__item ${!n.read ? 'notif-list__item--unread' : ''}`}
              >
                <div className="notif-list__item-indicator">
                  {!n.read && <span className="notif-list__unread-dot" />}
                </div>
                <div className="notif-list__item-content">
                  <div className="notif-list__item-title">{n.title}</div>
                  <div className="notif-list__item-message">{n.message}</div>
                  <div className="notif-list__item-meta">
                    <span className="notif-list__item-time">{formatTime(n.created_at)}</span>
                    {n.is_admin_notification && (
                      <span className="notif-list__admin-badge">Admin</span>
                    )}
                  </div>
                </div>
                {!n.read && (
                  <button
                    className="notif-list__mark-read"
                    onClick={() => markAsRead(n.id)}
                  >
                    Mark as read
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
