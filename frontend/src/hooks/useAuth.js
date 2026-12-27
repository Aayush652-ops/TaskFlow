import { createContext, useContext } from 'react'

export const AuthContext = createContext(null)

// { user, signIn(credentials), signOut() }
export const useAuth = () => useContext(AuthContext)
