import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { AuthUser, getMeApi, loginApi } from '../api/auth';
import { onUnauthorized } from '../api/client';
import { deleteSecure, getSecure, saveSecure, STORAGE_KEYS } from '../utils/secureStorage';

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  biometricReady: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithBiometric: () => Promise<boolean>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [biometricReady, setBiometricReady] = useState(false);

  const logout = useCallback(async () => {
    await deleteSecure(STORAGE_KEYS.TOKEN);
    await deleteSecure(STORAGE_KEYS.USER);
    setUser(null);
  }, []);

  useEffect(() => {
    return onUnauthorized(() => {
      setUser(null);
    });
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const hasHw = await LocalAuthentication.hasHardwareAsync();
        const enrolled = await LocalAuthentication.isEnrolledAsync();
        const savedToken = await getSecure(STORAGE_KEYS.TOKEN);
        if (active) setBiometricReady(Boolean(hasHw && enrolled && savedToken));

        if (savedToken) {
          const me = await getMeApi();
          if (active) {
            setUser(me);
            await saveSecure(STORAGE_KEYS.USER, JSON.stringify(me));
          }
        }
      } catch {
        await deleteSecure(STORAGE_KEYS.TOKEN);
        await deleteSecure(STORAGE_KEYS.USER);
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { token, user: loggedUser } = await loginApi(email.trim(), password);
    await saveSecure(STORAGE_KEYS.TOKEN, token);
    await saveSecure(STORAGE_KEYS.USER, JSON.stringify(loggedUser));
    setUser(loggedUser);
  }, []);

  const loginWithBiometric = useCallback(async () => {
    const savedToken = await getSecure(STORAGE_KEYS.TOKEN);
    if (!savedToken) return false;
    const res = await LocalAuthentication.authenticateAsync({
      promptMessage: 'CARE AI 보안 인증',
      cancelLabel: '취소',
      fallbackLabel: '비밀번호 사용',
    });
    if (!res.success) return false;
    const me = await getMeApi();
    setUser(me);
    return true;
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, biometricReady, login, loginWithBiometric, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
