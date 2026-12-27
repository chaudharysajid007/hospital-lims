import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const ICON = {
  home: 'M3 11l9-8 9 8 M5 10v10h5v-6h4v6h5V10',
  order: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M12 11v6 M9 14h6',
  track: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M21 21l-4.3-4.3',
  receiving: 'M22 12h-6l-2 3h-4l-2-3H2 M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
  queue: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
  workspace: 'M9 3h6 M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3',
  processed: 'M22 11.1V12a10 10 0 1 1-5.9-9.1 M22 4L12 14l-3-3',
  reports: 'M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z M14 3v5h5 M9 13h6 M9 17h6',
  users: 'M17 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M21 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
};

const MENU = [
  { to: '/', label: 'Home', icon: 'home', roles: ['super_admin', 'technician', 'receptionist'], end: true },
  { to: '/new-order', label: 'New Order', icon: 'order', roles: ['super_admin', 'receptionist'] },
  { to: '/track', label: 'Track Order', icon: 'track', roles: ['super_admin', 'technician', 'receptionist'] },
  { to: '/receiving', label: 'Batch Receiving', icon: 'receiving', roles: ['super_admin', 'technician'] },
  { to: '/queue', label: 'Work Queue', icon: 'queue', roles: ['super_admin', 'technician'] },
  { to: '/workspace', label: 'Result Workspace', icon: 'workspace', roles: ['super_admin', 'technician'] },
  { to: '/processed', label: 'Today Processed', icon: 'processed', roles: ['super_admin', 'technician', 'receptionist'] },
  { to: '/reports', label: 'Reports', icon: 'reports', roles: ['super_admin', 'technician', 'receptionist'] },
  { to: '/users', label: 'Users', icon: 'users', roles: ['super_admin'] },
];

const ROLE_LABEL = {
  super_admin: 'Super Admin',
  technician: 'Technician',
  receptionist: 'Receptionist',
};

function Icon({ name, size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICON[name]} />
    </svg>
  );
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState(document.documentElement.dataset.theme || 'dark');

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('theme', next);
    setTheme(next);
  };

  const nextTheme = theme === 'dark' ? 'light' : 'dark';

  return (
    <div className="app">
      <aside className={'sidebar' + (open ? ' open' : '')}>
        <div className="brand">
          <span className="brand-logo">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#052e2b" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3" />
            </svg>
          </span>
          <span>Chaudhary<br />Diagnostic</span>
        </div>
        <nav className="nav">
          {MENU.filter((m) => m.roles.includes(user.role)).map((m) => (
            <NavLink
              key={m.to}
              to={m.to}
              end={m.end}
              className={({ isActive }) => 'nav-link' + (isActive ? ' active' : '')}
              onClick={() => setOpen(false)}
            >
              <Icon name={m.icon} />
              {m.label}
            </NavLink>
          ))}
        </nav>
      </aside>

      <div className={'overlay' + (open ? ' show' : '')} onClick={() => setOpen(false)} />

      <div className="main-col">
        <header className="topbar">
          <button className="icon-btn menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
            <Icon name="menu" size={22} />
          </button>
          <span className="spacer" />
          <div className="user-chip">
            <span className="avatar">{(user.name || '?').trim().charAt(0).toUpperCase()}</span>
            <span className="user-meta">
              <span className="user-name">{user.name}</span>
              <span className="user-role">{ROLE_LABEL[user.role] || user.role}</span>
            </span>
          </div>
          <button className="icon-btn" onClick={toggleTheme} aria-label={'Switch to ' + nextTheme + ' theme'}>
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
          <button className="icon-btn" onClick={logout} aria-label="Log out">
            <Icon name="logout" />
          </button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
