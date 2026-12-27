import { useEffect, useState } from 'react'
import { Outlet } from 'react-router'
import Brand from './Brand.jsx'
import Sidebar from './Sidebar.jsx'

// Sidebar plus main content. On narrow screens the sidebar becomes a slide-in menu.
export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false)
  const closeMenu = () => setMenuOpen(false)

  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [menuOpen])

  return (
    <div className="layout">
      <header className="topbar">
        <button
          type="button"
          className="menu-button"
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          aria-controls="sidebar"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <Brand />
      </header>

      <Sidebar open={menuOpen} onNavigate={closeMenu} />
      {menuOpen && <div className="backdrop" onClick={closeMenu} />}

      <main className="content">
        <div className="content-inner">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
