import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { evaluatePassword, type PasswordStrength } from '../lib/passwordStrength'

export function ResetPasswordPage() {
  const navigate = useNavigate()
  const [checking, setChecking] = useState(true)
  const [hasSession, setHasSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [loading, setLoading] = useState(false)
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    let settled = false
    const markReady = () => {
      if (settled) return
      settled = true
      setChecking(false)
    }

    // Supabase fires PASSWORD_RECOVERY once the token in the link is accepted
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session?.user && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN')) {
        setHasSession(true)
        markReady()
      }
    })

    const consumeLink = async () => {
      const url = new URL(window.location.href)
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''))
      const code = url.searchParams.get('code')
      const accessToken = hashParams.get('access_token')
      const refreshToken = hashParams.get('refresh_token')
      const errorDescription =
        url.searchParams.get('error_description') ?? hashParams.get('error_description')

      if (errorDescription) {
        setLinkError(decodeURIComponent(errorDescription))
      }

      try {
        if (code) {
          // PKCE-style link: trade the one-time code for a session
          await supabase.auth.exchangeCodeForSession(code)
        } else if (accessToken && refreshToken) {
          // Implicit-style link: the tokens are in the URL fragment
          await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken })
        }
      } catch {
        // A used or malformed token simply leaves no session; handled below
      }

      // Strip token material from the address bar so a refresh can't re-use or lose it
      window.history.replaceState({}, document.title, window.location.pathname)

      const { data: { session } } = await supabase.auth.getSession()
      if (session?.user) {
        setHasSession(true)
      }
      markReady()
    }

    consumeLink()

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    const strength = evaluatePassword(password)
    if (strength.score <= 2) {
      setError('Please choose a stronger password. It should be at least 8 characters with a mix of uppercase, lowercase, numbers, and special characters.')
      return
    }

    setLoading(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setLoading(false)

    if (updateError) {
      setError(updateError.message)
      return
    }

    setSuccess(true)
  }

  const handleContinue = async () => {
    await supabase.auth.signOut()
    navigate('/login', { replace: true })
  }

  const strength: PasswordStrength | null = password.length > 0 ? evaluatePassword(password) : null

  if (checking) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-card__title">Checking reset link...</h1>
        </div>
      </div>
    )
  }

  if (!hasSession) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <Link to="/" className="auth-card__back" aria-label="Back to landing page">
            <span className="auth-card__back-icon" aria-hidden="true">{'\u2190'}</span>
            Back to home
          </Link>
          <h1 className="auth-card__title">Reset link invalid</h1>
          {linkError && <p className="auth-form__error">{linkError}</p>}
          <p className="verify-email__text">
            This password reset link is invalid or has expired. Request a new one from the sign-in page.
          </p>
          <div className="verify-email__actions">
            <button className="auth-form__submit" onClick={() => navigate('/login')}>
              Back to sign in
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (success) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-card__title">Password updated</h1>
          <p className="verify-email__text">
            Your password has been changed. You can now sign in with your new password.
          </p>
          <div className="verify-email__actions">
            <button className="auth-form__submit" onClick={handleContinue}>
              Continue to sign in
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Link to="/" className="auth-card__back" aria-label="Back to landing page">
          <span className="auth-card__back-icon" aria-hidden="true">{'\u2190'}</span>
          Back to home
        </Link>

        <h1 className="auth-card__title">Set a new password</h1>

        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-form__field">
            <label className="auth-form__label" htmlFor="new-password">New password</label>
            <div className="auth-form__input-wrap">
              <input
                id="new-password"
                className="auth-form__input auth-form__input--with-toggle"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="********"
              />
              <button
                type="button"
                className="auth-form__toggle"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                tabIndex={-1}
              >
                {showPassword ? '\u{1F441}' : '\u25CF\u25CF'}
              </button>
            </div>
            {strength && (
              <div className="pw-strength">
                <div className="pw-strength__bar">
                  <div
                    className={`pw-strength__fill pw-strength__fill--${strength.label.toLowerCase()}`}
                    style={{ width: `${(strength.score / 5) * 100}%` }}
                  />
                </div>
                <span className={`pw-strength__label pw-strength__label--${strength.label.toLowerCase()}`}>
                  {strength.label}
                </span>
                <ul className="pw-strength__checks">
                  {strength.checks.map((c) => (
                    <li key={c.label} className={c.passed ? 'pw-strength__check--passed' : ''}>
                      <span className="pw-strength__check-icon">{c.passed ? '\u2713' : '\u25CB'}</span>
                      {c.label}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="auth-form__field">
            <label className="auth-form__label" htmlFor="confirm-password">Confirm new password</label>
            <input
              id="confirm-password"
              className="auth-form__input"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              placeholder="********"
            />
          </div>

          {error && <p className="auth-form__error">{error}</p>}

          <button className="auth-form__submit" type="submit" disabled={loading}>
            {loading ? 'Saving...' : 'Set new password'}
          </button>
        </form>
      </div>
    </div>
  )
}
