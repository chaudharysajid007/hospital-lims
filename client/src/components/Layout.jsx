import { useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const MENU = [
  { to: '/new-order', label: 'New Order', roles: ['super_admin', 'admin', 'receptionist'] },
  { to: '/track', label: 'Track Order', roles: ['super_admin', 'admin', 'technician', 'receptionist'] },
  { to: '/receiving', label: 'Batch Receiving', roles: ['super_admin', 'admin', 'technician', 'receptionist'] },
  { to: '/queue', label: 'Work Queue', roles: ['super_admin', 'admin', 'technician'] },
  { to: '/workspace', label: 'Result Workspace', roles: ['super_admin', 'admin', 'technician'] },
  { to: '/processed', label: 'Today Processed', roles: ['super_admin', 'admin', 'technician', 'receptionist'] },
  { to: '/reports', label: 'Reports', roles: ['super_admin', 'admin', 'receptionist'] },
    { to: '/users', label: 'Users', roles: ['super_admin'] },
];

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

  return (
    <div className="app">
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">Chaudhary Diagnostic</div>
        {MENU.filter((m) => m.roles.includes(user.role)).map((m) => (
          <NavLink
            key={m.to}
            to={m.to}
            className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
            onClick={() => setOpen(false)}
          >
            {m.label}
          </NavLink>
        ))}
      </aside>

      <div className={`overlay ${open ? 'show' : ''}`} onClick={() => setOpen(false)} />

      <div className="main-col">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setOpen(true)}>☰</button>
          <span className="spacer" />
          <span>
            {user.name} <small>({user.role})</small>
          </span>
          <button onClick={toggleTheme}>{theme === 'dark' ? 'Light' : 'Dark'}</button>
          <button onClick={logout}>Log out</button>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}