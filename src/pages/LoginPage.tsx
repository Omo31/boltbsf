import { useState } from 'react'
import { useNavigate, useLocation, Navigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { evaluatePassword } from '../lib/passwordStrength'

type Mode = 'signin' | 'signup' | 'forgot'

export function LoginPage() {
  const { signIn, signUp, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [mode, setMode] = useState<Mode>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [info, setInfo] = useState<string | null>(null)

  const locationState = location.state as { from?: { pathname: string }; draftSaved?: boolean } | null
  const from = locationState?.from?.pathname ?? '/'
  const draftSaved = locationState?.draftSaved ?? false

  if (user && mode !== 'forgot') {
    return <Navigate to={from} replace />
  }

  const switchMode = (newMode: Mode) => {
    setMode(newMode)
    setError(null)
    setInfo(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    setLoading(true)

    if (mode === 'forgot') {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      setLoading(false)
      if (resetError) {
        setError(resetError.message)
      } else {
        setInfo('Password reset link sent. Check your email inbox.')
      }
      return
    }

    if (mode === 'signin') {
      const { error } = await signIn(email, password)
      setLoading(false)
      if (error) {
        setError(error)
      } else {
        navigate(from, { replace: true })
      }
    } else {
      const strength = evaluatePassword(password)
      if (strength.score <= 2) {
        setError('Please choose a stronger password. It should be at least 8 characters with a mix of uppercase, lowercase, numbers, and special characters.')
        setLoading(false)
        return
      }
      const { error } = await signUp(email, password, `${firstName} ${lastName}`.trim())
      setLoading(false)
      if (error) {
        setError(error)
      } else {
        setMode('signin')
        setInfo('Account created! We sent a verification link to your email. Please click the link to verify your account, then sign in.')
      }
    }
  }

  const title = mode === 'forgot' ? 'Reset password' : mode === 'signin' ? 'Sign in' : 'Create account'
  const submitLabel = loading
    ? 'Please wait...'
    : mode === 'forgot'
      ? 'Send reset link'
      : mode === 'signin'
        ? 'Sign in'
        : 'Sign up'

  return (
    <div className="auth-page">
      <div className="auth-card">
        <Link to="/" className="auth-card__back" aria-label="Back to landing page">
          <span className="auth-card__back-icon" aria-hidden="true">{'\u2190'}</span>
          Back to home
        </Link>

        <h1 className="auth-card__title">{title}</h1>

        {draftSaved && (
          <p className="auth-form__info">
            Your order draft has been saved. Sign in or create an account to submit it — your form will still be there when you return.
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'signup' && (
            <div className="auth-form__row">
              <div className="auth-form__field">
                <label className="auth-form__label" htmlFor="firstName">First name</label>
                <input
                  id="firstName"
                  className="auth-form__input"
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1))}
                  required
                  placeholder="John"
                />
              </div>
              <div className="auth-form__field">
                <label className="auth-form__label" htmlFor="lastName">Last name</label>
                <input
                  id="lastName"
                  className="auth-form__input"
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value.charAt(0).toUpperCase() + e.target.value.slice(1))}
                  required
                  placeholder="Doe"
                />
              </div>
            </div>
          )}

          <div className="auth-form__field">
            <label className="auth-form__label" htmlFor="email">Email</label>
            <input
              id="email"
              className="auth-form__input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              placeholder="you@example.com"
            />
          </div>

          {mode !== 'forgot' && (
            <div className="auth-form__field">
              <label className="auth-form__label" htmlFor="password">Password</label>
              <div className="auth-form__input-wrap">
                <input
                  id="password"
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
              {mode === 'signup' && password.length > 0 && (
                <div className="pw-strength">
                  <div className="pw-strength__bar">
                    <div
                      className={`pw-strength__fill pw-strength__fill--${evaluatePassword(password).label.toLowerCase()}`}
                      style={{ width: `${(evaluatePassword(password).score / 5) * 100}%` }}
                    />
                  </div>
                  <span className={`pw-strength__label pw-strength__label--${evaluatePassword(password).label.toLowerCase()}`}>
                    {evaluatePassword(password).label}
                  </span>
                  <ul className="pw-strength__checks">
                    {evaluatePassword(password).checks.map((c) => (
                      <li key={c.label} className={c.passed ? 'pw-strength__check--passed' : ''}>
                        <span className="pw-strength__check-icon">{c.passed ? '\u2713' : '\u25CB'}</span>
                        {c.label}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {mode === 'signup' && password.length === 0 && (
                <p className="pw-strength__hint">Choose a strong password with at least 8 characters, including uppercase, lowercase, numbers, and special characters.</p>
              )}
            </div>
          )}

          {mode === 'signin' && (
            <button
              type="button"
              className="auth-form__link-btn"
              onClick={() => switchMode('forgot')}
            >
              Forgot password?
            </button>
          )}

          {error && <p className="auth-form__error">{error}</p>}
          {info && <p className="auth-form__info">{info}</p>}

          <button className="auth-form__submit" type="submit" disabled={loading}>
            {submitLabel}
          </button>
        </form>

        <p className="auth-card__switch">
          {mode === 'forgot' ? (
            <>
              Remember your password?{' '}
              <button className="auth-card__switch-btn" onClick={() => switchMode('signin')}>
                Sign in
              </button>
            </>
          ) : mode === 'signin' ? (
            <>
              Don't have an account?{' '}
              <button className="auth-card__switch-btn" onClick={() => switchMode('signup')}>
                Sign up
              </button>
            </>
          ) : (
            <>
              Already have an account?{' '}
              <button className="auth-card__switch-btn" onClick={() => switchMode('signin')}>
                Sign in
              </button>
            </>
          )}
        </p>
      </div>
    </div>
  )
}
