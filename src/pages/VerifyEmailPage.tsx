import { useState, useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

export function VerifyEmailPage() {
  const navigate = useNavigate()
  const { user, signOut } = useAuth()
  const [email, setEmail] = useState(user?.email ?? '')
  const [info, setInfo] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [verifying, setVerifying] = useState(false)
  const [verified, setVerified] = useState(false)
  const handledRef = useRef(false)

  useEffect(() => {
    if (handledRef.current) return
    handledRef.current = true

    const handleMagicLink = async () => {
      setVerifying(true)
      const { data: { session } } = await supabase.auth.getSession()
      if (!session?.user) {
        setVerifying(false)
        return
      }

      // Magic link gave us a session — mark the profile as verified
      const { error: rpcError } = await supabase.rpc('verify_own_email')
      if (rpcError) {
        setError('Could not verify your email. Please try resending the link.')
        setVerifying(false)
        return
      }

      setVerified(true)
      setInfo('Email verified successfully! You can now sign in.')

      // Sign out — the user needs to sign in with their password
      await supabase.auth.signOut()
      setVerifying(false)
    }

    handleMagicLink()
  }, [])

  const handleResend = async () => {
    setError(null)
    setInfo(null)
    const targetEmail = email || user?.email
    if (!targetEmail) {
      setError('Enter your email address to resend the verification link.')
      return
    }
    setLoading(true)
    const { error: resendError } = await supabase.auth.signInWithOtp({
      email: targetEmail,
      options: {
        emailRedirectTo: `${window.location.origin}/verify-email`,
      },
    })
    setLoading(false)
    if (resendError) {
      setError(resendError.message)
    } else {
      setInfo('Verification link sent. Check your inbox (and spam folder).')
    }
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  if (verifying) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-card__title">Verifying your email...</h1>
          <p className="verify-email__text">Please wait while we confirm your email address.</p>
        </div>
      </div>
    )
  }

  if (verified) {
    return (
      <div className="auth-page">
        <div className="auth-card">
          <h1 className="auth-card__title">Email verified!</h1>
          <p className="verify-email__text">
            Your email has been verified successfully. You can now sign in to your account.
          </p>
          <div className="verify-email__actions">
            <button className="auth-form__submit" onClick={() => navigate('/login')}>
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

        <h1 className="auth-card__title">Verify your email</h1>
        <p className="verify-email__text">
          We sent a verification link to your email address. Please click the link in
          the email to verify your account, then come back and sign in.
          Don't forget to check your spam folder if you don't see it in your inbox.
        </p>

        {!user && (
          <div className="auth-form__field">
            <label className="auth-form__label" htmlFor="resend-email">Your email</label>
            <input
              id="resend-email"
              className="auth-form__input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>
        )}

        {error && <p className="auth-form__error">{error}</p>}
        {info && <p className="auth-form__info">{info}</p>}

        <div className="verify-email__actions">
          <button className="auth-form__submit" onClick={handleResend} disabled={loading}>
            {loading ? 'Sending...' : 'Resend verification email'}
          </button>
          {user ? (
            <button className="auth-card__switch-btn" onClick={handleSignOut}>
              Sign out and use a different account
            </button>
          ) : (
            <button className="auth-card__switch-btn" onClick={() => navigate('/login')}>
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
