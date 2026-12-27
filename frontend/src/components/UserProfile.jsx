import { useAuth } from '../hooks/useAuth.js'
import Icon from './Icon.jsx'

export default function UserProfile() {
  const { user, signOut } = useAuth()

  return (
    <div className="profile">
      <span className="avatar" aria-hidden="true">
        {[...user.name][0].toUpperCase()}
      </span>
      <div className="profile-text">
        <strong>{user.name}</strong>
        <span>{user.email}</span>
      </div>
      <button type="button" className="icon-button" aria-label="Log out" onClick={signOut}>
        <Icon name="logout" />
      </button>
    </div>
  )
}
