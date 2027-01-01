import React, { createContext, useContext, useState, useEffect } from 'react';
import axios from 'axios';
import api from '../services/api';

export interface UserProfile {
  username: string;
  staff_id: string;
  role: 'doctor' | 'nurse' | 'receptionist' | 'admin';
  ward_id?: number;
  first_name: string;
  last_name: string;
}

interface AuthContextType {
  user: UserProfile | null;
  authError: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    api.get('/auth/me')
      .then(res => {
        setUser(res.data);
        setAuthError(null);
      })
      .catch((err: unknown) => {
        setUser(null);
        if (!axios.isAxiosError(err) || err.response?.status !== 401) {
          setAuthError('Could not verify the current session. Please try signing in again.');
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const login = async (username: string, password: string) => {
    setAuthError(null);
    const res = await api.post('/auth/login', { username, password });
    setUser(res.data);
    setAuthError(null);
  };

  const logout = async () => {
    await api.post('/auth/logout');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, authError, login, logout, loading }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
