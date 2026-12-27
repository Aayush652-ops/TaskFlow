import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// { user, expired, signIn(credentials), signOut() }
export const useAuth = () => useContext(AuthContext)
