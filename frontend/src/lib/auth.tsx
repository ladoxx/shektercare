'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import { authApi, permissionsApi } from './api';
import { User, PermissionMap, PERMISSION_KEYS } from '@/types';

const EMPTY_PERMISSIONS = Object.fromEntries(PERMISSION_KEYS.map(k => [k, false])) as PermissionMap;

interface AuthContextType {
  user: User | null;
  permissions: PermissionMap;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
  updateUser: (updated: Partial<User>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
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
      // Clean up any legacy localStorage token/user left over from older versions
      if (typeof window !== 'undefined') {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
      }
      // Skip /auth/me probe on purely public pages unless navigating to shelter/login
      const pathname = typeof window !== 'undefined' ? window.location.pathname : '';
      if (pathname === '/adopt' || pathname === '/forgot-password' || pathname === '/reset-password') {
        setIsLoading(false);
        return;
      }
      try {
        const userData = await authApi.getMe();
        setUser(userData);
        await loadPermissions();
      } catch {
        setUser(null);
        setPermissions(EMPTY_PERMISSIONS);
      } finally {
        setIsLoading(false);
      }
    };
    initAuth();
  }, []);

  const login = async (email: string, password: string): Promise<User> => {
    const response = await authApi.login(email, password);
    const { user: userData } = response;
    setUser(userData);
    await loadPermissions();
    return userData;
  };

  const logout = async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
    setPermissions(EMPTY_PERMISSIONS);
  };

  const updateUser = (updated: Partial<User>) => {
    setUser(prev => (prev ? { ...prev, ...updated } : prev));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        refreshPermissions: loadPermissions,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
