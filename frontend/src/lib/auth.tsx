'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi, permissionsApi } from './api';
import { User, PermissionMap, PERMISSION_KEYS } from '@/types';

const EMPTY_PERMISSIONS = Object.fromEntries(PERMISSION_KEYS.map(k => [k, false])) as PermissionMap;

interface AuthContextType {
  user: User | null;
  token: string | null;
  permissions: PermissionMap;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  logout: () => void;
  refreshPermissions: () => Promise<void>;
  updateUser: (updated: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<PermissionMap>(EMPTY_PERMISSIONS);
  const [isLoading, setIsLoading] = useState(true);

  const loadPermissions = async () => {
    try {
      const data = await permissionsApi.getMe();
      setPermissions(data.permissions || EMPTY_PERMISSIONS);
    } catch {
      setPermissions(EMPTY_PERMISSIONS);
    }
  };

  useEffect(() => {
    const initAuth = async () => {
      try {
        const storedToken = localStorage.getItem('auth_token');
        if (storedToken) {
          setToken(storedToken);
          const userData = await authApi.getMe();
          setUser(userData);
          await loadPermissions();
        }
      } catch {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
        document.cookie = 'auth_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT';
        setToken(null);
        setUser(null);
        setPermissions(EMPTY_PERMISSIONS);
      } finally {
        setIsLoading(false);
      }
    };
    initAuth();
  }, []);

  const login = async (email: string, password: string) => {
    const response = await authApi.login(email, password);
    const { token: newToken, user: userData } = response;
    localStorage.setItem('auth_token', newToken);
    localStorage.setItem('auth_user', JSON.stringify(userData));
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toUTCString();
    document.cookie = `auth_token=${newToken}; path=/; expires=${expires}; SameSite=Lax`;
    setToken(newToken);
    setUser(userData);
    await loadPermissions();
  };

  const logout = () => {
    localStorage.removeItem('auth_token');
    localStorage.removeItem('auth_user');
    document.cookie = 'auth_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT';
    setToken(null);
    setUser(null);
    setPermissions(EMPTY_PERMISSIONS);
  };

  const updateUser = (updated: Partial<User>) => {
    setUser(prev => prev ? { ...prev, ...updated } : prev);
  };

  return (
    <AuthContext.Provider value={{ user, token, permissions, isLoading, isAuthenticated: !!user && !!token, login, logout, refreshPermissions: loadPermissions, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
