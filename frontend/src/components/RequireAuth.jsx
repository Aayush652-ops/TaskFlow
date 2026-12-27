import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'

// Sends signed-out visitors to the login page, remembering where they were going
export default function RequireAuth() {
  const { user } = useAuth()
  const location = useLocation()

  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}
