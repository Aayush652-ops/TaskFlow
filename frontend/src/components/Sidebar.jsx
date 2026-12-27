import { NavLink } from 'react-router'
import ApiStatus from './ApiStatus.jsx'
import Brand from './Brand.jsx'
import Icon from './Icon.jsx'
import UserProfile from './UserProfile.jsx'

const LINKS = [
  { to: '/', label: 'Dashboard', icon: 'dashboard' },
  { to: '/tasks', label: 'My Tasks', icon: 'tasks' },
  { to: '/completed', label: 'Completed', icon: 'completed' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

export default function Sidebar({ open, onNavigate }) {
  return (
    <aside id="sidebar" className={open ? 'sidebar sidebar-open' : 'sidebar'}>
      <Brand />

      <nav aria-label="Main">
        {LINKS.map(({ to, label, icon }) => (
          // "end" stops "/" from also matching every other page
          <NavLink key={to} to={to} end={to === '/'} className="nav-link" onClick={onNavigate}>
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <ApiStatus />
        <UserProfile />
      </div>
    </aside>
  )
}
