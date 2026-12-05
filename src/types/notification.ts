export type NotificationType =
  | 'welcome'
  | 'new_user_signup'
  | 'user_verified'

export interface Notification {
  id: string
  user_id: string | null
  is_admin_notification: boolean
  type: NotificationType
  title: string
  message: string
  read: boolean
  created_at: string
}
