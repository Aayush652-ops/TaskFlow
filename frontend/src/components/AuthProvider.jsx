import { useCallback, useEffect, useState } from 'react'
import { AuthContext } from '../hooks/useAuth.js'
import { setAuthToken, setUnauthorizedHandler } from '../services/api.js'
import { login } from '../services/authService.js'

// sessionStorage survives a page reload and is cleared when the tab closes
const STORAGE_KEY = 'taskflow.session'

function restoreSession() {
  try {
    const session = JSON.parse(sessionStorage.getItem(STORAGE_KEY))
    if (session?.token && session?.user) {
      setAuthToken(session.token)
      return session.user
    }
  } catch {
    // unreadable storage just means signed out
  }
  return null
}

export default function AuthProvider({ children }) {
  const [user, setUser] = useState(restoreSession)

  const signOut = useCallback(() => {
    sessionStorage.removeItem(STORAGE_KEY)
    setAuthToken(null)
    setUser(null)
  }, [])

  const signIn = useCallback(async (credentials) => {
    const { token, user: signedIn } = await login(credentials)
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ token, user: signedIn }))
    setAuthToken(token)
    setUser(signedIn)
  }, [])

  useEffect(() => setUnauthorizedHandler(signOut), [signOut])

  return <AuthContext value={{ user, signIn, signOut }}>{children}</AuthContext>
}
