import { createContext, useContext, useState, useEffect } from 'react';
import { API_CONFIG } from '../config/apiConfig';

const AuthContext = createContext(null);

const normalizeUser = (rawUser) => {
  if (!rawUser) return null;
  return {
    ...rawUser,
    id: rawUser.id || rawUser.userId,
    userId: rawUser.userId || rawUser.id,
  };
};

export const AuthContextProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('authToken');
    if (token) {
      fetch(`${API_CONFIG.baseURL}/auth/me`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })
        .then((res) => {
          if (!res.ok) {
            throw new Error(`Auth verification failed (${res.status})`);
          }
          return res.json();
        })
        .then((data) => {
          if (data.success && data.user) {
            setUser(normalizeUser(data.user));
          } else {
            localStorage.removeItem('authToken');
          }
        })
        .catch((err) => {
          console.error('Auth check error:', err);
          localStorage.removeItem('authToken');
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  const login = (token, userData) => {
    if (token) {
      localStorage.setItem('authToken', token);
    }
    setUser(normalizeUser(userData));
  };

  const logout = () => {
    localStorage.removeItem('authToken');
    setUser(null);
  };

  const updateUser = (userData) => {
    setUser(normalizeUser(userData));
  };

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
export const useUser = () => {
  const auth = useContext(AuthContext);
  return {
    user: auth?.user || null,
    role: auth?.user?.role || null,
    loading: auth?.loading ?? false,
  };
};
