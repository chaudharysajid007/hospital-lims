import { createContext, useContext, useState } from 'react';
import api from '../api/axios';
import { dropAllBackups } from '../utils/draftBackup';

// Old versions kept the login in localStorage (stays after the browser closes). Remove it.
try {
  const legacy = window.localStorage;
  legacy.removeItem('token');
  legacy.removeItem('user');
} catch {
  // storage blocked: nothing to remove
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem('user'));
    } catch {
      return null;
    }
  });

  const login = async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    sessionStorage.setItem('token', data.token);
    sessionStorage.setItem('user', JSON.stringify(data.user));
    dropAllBackups(data.user.id);
    setUser(data.user);
  };

  const logout = () => {
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    dropAllBackups();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => useContext(AuthContext);
