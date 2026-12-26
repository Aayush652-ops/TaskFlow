import { NavLink } from 'react-router'
import ApiStatus from './ApiStatus.jsx'

const LINKS = [
  { to: '/', label: 'Dashboard' },
  { to: '/tasks', label: 'Tasks' },
]

export default function Sidebar({ open, onNavigate }) {
  return (
    <aside id="sidebar" className={open ? 'sidebar sidebar-open' : 'sidebar'}>
      <span className="brand">TaskFlow</span>

      <nav aria-label="Main">
        {LINKS.map(({ to, label }) => (
          // "end" stops "/" from also matching every other page
          <NavLink key={to} to={to} end={to === '/'} className="nav-link" onClick={onNavigate}>
            {label}
          </NavLink>
        ))}
      </nav>

      <ApiStatus />
    </aside>
  )
}
