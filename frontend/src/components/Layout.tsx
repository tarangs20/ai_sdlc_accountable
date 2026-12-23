import { NavLink } from 'react-router-dom';
import type { ReactNode } from 'react';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/pipeline', label: 'Pipeline', end: false },
  { to: '/deals', label: 'Deals', end: false },
  { to: '/contacts', label: 'Contacts', end: false },
  { to: '/organizations', label: 'Organizations', end: false },
];

export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <div className="shell-container">
        <header className="topbar">
          <div className="brand-cluster">
            <div className="brand-name">Accountable</div>
            <div className="brand-sub">Sales CRM</div>
          </div>
          <nav className="pill-nav" aria-label="Main navigation">
            {NAV_ITEMS.map(({ to, label, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) => `pill-nav-item${isActive ? ' active' : ''}`}
              >
                {label}
              </NavLink>
            ))}
          </nav>
        </header>
        <main className="main-area">{children}</main>
      </div>
    </div>
  );
}
