import { Navigate, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuth } from '../context/AuthContext'

interface ProtectedRouteProps {
  children: ReactNode
  requireAuth?: boolean
  requireVerifiedEmail?: boolean
  requireAdminAccess?: boolean
}

export function ProtectedRoute({
  children,
  requireAuth = false,
  requireVerifiedEmail = false,
  requireAdminAccess = false,
}: ProtectedRouteProps) {
  const { user, profile, loading, emailVerified, canAccessAdmin } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
        <p>Loading...</p>
      </div>
    )
  }

  if (requireAuth && !user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (requireVerifiedEmail && (!user || !emailVerified)) {
    if (!user) {
      return <Navigate to="/login" state={{ from: location }} replace />
    }
    return <Navigate to="/verify-email" replace />
  }

  if (requireAdminAccess && (!user || !canAccessAdmin || !profile)) {
    return <Navigate to="/" replace />
  }

  return <>{children}</>
}
