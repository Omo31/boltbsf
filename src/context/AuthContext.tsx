import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react'
import { supabase } from '../lib/supabase'
import type { AuthContextValue, Profile, UserRole, AdminTabKey } from '../types/auth'

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

const ROLE_LEVELS: Record<UserRole, number> = {
  user: 1,
  admin: 2,
  super_admin: 3,
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<{ id: string; email: string } | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [adminRoles, setAdminRoles] = useState<AdminTabKey[]>([])
  const [loading, setLoading] = useState(true)
  const [emailVerified, setEmailVerified] = useState(false)

  const updateEmailVerified = useCallback((profileData: Profile | null) => {
    setEmailVerified(profileData?.email_verified ?? false)
  }, [])

  const fetchProfile = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('Error fetching profile:', error.message)
      return
    }

    if (!data) {
      const { data: userData } = await supabase.auth.getUser()
      if (userData.user?.email) {
        const { error: insertError } = await supabase
          .from('profiles')
          .insert({
            id: userId,
            email: userData.user.email,
            display_name: userData.user.email.split('@')[0],
          })
        if (insertError) {
          console.error('Error creating profile:', insertError.message)
          return
        }
        const { data: newProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', userId)
          .maybeSingle()
        const profileData = newProfile as Profile | null
        setProfile(profileData)
        updateEmailVerified(profileData)
      }
      return
    }

    const profileData = data as Profile
    setProfile(profileData)
    updateEmailVerified(profileData)
  }, [updateEmailVerified])

  const fetchAdminRoles = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from('user_admin_roles')
      .select('role_key')
      .eq('user_id', userId)

    if (error) {
      console.error('Error fetching admin roles:', error.message)
      return
    }

    setAdminRoles((data ?? []).map((r) => r.role_key as AdminTabKey))
  }, [])

  useEffect(() => {
    let mounted = true

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      if (session?.user) {
        setUser({ id: session.user.id, email: session.user.email ?? '' })
        Promise.all([
          fetchProfile(session.user.id),
          fetchAdminRoles(session.user.id),
        ]).finally(() => setLoading(false))
      } else {
        setLoading(false)
      }
    })

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      ;(async () => {
        if (session?.user) {
          setUser({ id: session.user.id, email: session.user.email ?? '' })
          await Promise.all([
            fetchProfile(session.user.id),
            fetchAdminRoles(session.user.id),
          ])
        } else {
          setUser(null)
          setProfile(null)
          setAdminRoles([])
          setEmailVerified(false)
        }
      })()
    })

    return () => {
      mounted = false
      subscription.unsubscribe()
    }
  }, [fetchProfile, fetchAdminRoles])

  const refreshProfile = useCallback(async () => {
    if (user) {
      await fetchProfile(user.id)
    }
  }, [user, fetchProfile])

  const refreshAdminRoles = useCallback(async () => {
    if (user) {
      await fetchAdminRoles(user.id)
    }
  }, [user, fetchAdminRoles])

  const signIn = useCallback(async (email: string, password: string) => {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) return { error: error.message }
    if (data.user) {
      const { data: profileData } = await supabase
        .from('profiles')
        .select('email_verified')
        .eq('id', data.user.id)
        .maybeSingle()
      if (!profileData?.email_verified) {
        await supabase.auth.signOut()
        setUser(null)
        setProfile(null)
        setAdminRoles([])
        setEmailVerified(false)
        return { error: 'Please verify your email before signing in. Check your inbox for the verification link.' }
      }
    }
    return { error: null }
  }, [])

  const signUp = useCallback(async (email: string, password: string, displayName?: string) => {
    const { data, error } = await supabase.auth.signUp({ email, password })
    if (error) return { error: error.message }
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        email,
        display_name: displayName ?? email.split('@')[0],
        email_verified: false,
      })
      if (profileError) return { error: profileError.message }

      // Sign out the auto-confirmed session so the user can't access the app yet
      await supabase.auth.signOut()
      setUser(null)
      setProfile(null)
      setAdminRoles([])
      setEmailVerified(false)

      // Send a magic link for email verification, redirecting to /verify-email
      await supabase.auth.signInWithOtp({
        email,
        options: {
          emailRedirectTo: `${window.location.origin}/verify-email`,
        },
      })
    }
    return { error: null }
  }, [])

  const signOut = useCallback(async () => {
    await supabase.auth.signOut()
    setUser(null)
    setProfile(null)
    setAdminRoles([])
    setEmailVerified(false)
  }, [])

  const hasMinRole = useCallback(
    (role: UserRole) => {
      if (!profile) return false
      return ROLE_LEVELS[profile.role] >= ROLE_LEVELS[role]
    },
    [profile]
  )

  const isSuperAdmin = profile?.role === 'super_admin'

  const canAccessAdmin = profile?.role === 'super_admin' || adminRoles.length > 0

  const hasAdminTab = useCallback(
    (tabKey: AdminTabKey) => {
      if (isSuperAdmin) return true
      return adminRoles.includes(tabKey)
    },
    [isSuperAdmin, adminRoles]
  )

  const value: AuthContextValue = {
    user,
    profile,
    adminRoles,
    loading,
    emailVerified,
    signIn,
    signUp,
    signOut,
    refreshProfile,
    refreshAdminRoles,
    hasMinRole,
    hasAdminTab,
    isSuperAdmin,
    canAccessAdmin,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return context
}
