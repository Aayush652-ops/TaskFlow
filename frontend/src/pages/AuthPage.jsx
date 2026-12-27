import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import Brand from '../components/Brand.jsx'
import { useAuth } from '../hooks/useAuth.js'
import { register } from '../services/authService.js'

// Login and registration share one form; "mode" picks which
export default function AuthPage({ mode }) {
  const isRegister = mode === 'register'
  const { user, expired, signIn } = useAuth()
  const location = useLocation()
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)

  if (user) {
    return <Navigate to={location.state?.from ?? '/'} replace />
  }

  async function submit(event) {
    event.preventDefault()
    const { name, email, password } = Object.fromEntries(new FormData(event.currentTarget))
    setSending(true)
    setError('')
    try {
      if (isRegister) await register({ name, email, password })
      await signIn({ email, password })
    } catch (failure) {
      setError(failure.message)
      setSending(false)
    }
  }

  return (
    <main className="auth">
      <div className="card auth-card">
        <Brand />
        <h1>{isRegister ? 'Create your account' : 'Welcome back'}</h1>

        {expired && (
          <p className="notice" role="status">
            Your session has ended. Log in again to continue.
          </p>
        )}

        <form className="form" onSubmit={submit}>
          {isRegister && (
            <label>
              Name
              <input name="name" autoComplete="name" maxLength={100} required />
            </label>
          )}
          <label>
            Email
            <input name="email" type="email" autoComplete="email" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete={isRegister ? 'new-password' : 'current-password'}
              minLength={isRegister ? 8 : undefined}
              required
            />
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="button button-primary" disabled={sending}>
            {sending ? 'Please wait…' : isRegister ? 'Create account' : 'Log in'}
          </button>
        </form>

        <p className="muted">
          {isRegister ? 'Already have an account? ' : 'New to TaskFlow? '}
          <Link to={isRegister ? '/login' : '/register'} state={location.state}>
            {isRegister ? 'Log in' : 'Create an account'}
          </Link>
        </p>
      </div>
    </main>
  )
}
