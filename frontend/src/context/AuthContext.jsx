import { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { setToken, API_URL } from '../api/client.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadUser = useCallback(async () => {
    const token = localStorage.getItem('devpulse_token');
    if (!token) { setLoading(false); return; }
    try {
      const res = await fetch(`${API_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Not authenticated');
      const { data } = await res.json();
      setUser(data);
    } catch {
      localStorage.removeItem('devpulse_token');
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadUser(); }, [loadUser]);

  const login = useCallback((token) => {
    setToken(token);
    loadUser();
  }, [loadUser]);

  const logout = useCallback(() => {
    localStorage.removeItem('devpulse_token');
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
