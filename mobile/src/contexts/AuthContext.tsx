import React, { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react';
import { AppState } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { authApi } from '../api/auth';
import { setUnauthorizedListener } from '../api/client';
import { secureStorage } from '../utils/secureStorage';
import { User, Permissions } from '../types';

interface AuthContextType {
  user: User | null;
  permissions: Permissions | null;
  token: string | null;
  loading: boolean;
  biometricAvailable: boolean;
  biometricEnabled: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithBiometrics: () => Promise<boolean>;
  setBiometricEnabled: (enabled: boolean) => Promise<void>;
  logout: () => Promise<void>;
  refreshPermissions: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

const BIOMETRIC_ENABLED_KEY = 'care_biometric_enabled';
const BIOMETRIC_CRED_KEY = 'care_biometric_creds';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [permissions, setPermissions] = useState<Permissions | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [biometricEnabled, setBiometricEnabledState] = useState(false);

  useEffect(() => {
    initAuth();
    setUnauthorizedListener(() => {
      setToken(null);
      setUser(null);
      setPermissions(null);
    });
    return () => setUnauthorizedListener(null);
  }, []);

  const syncSessionFromServer = useCallback(async () => {
    const [meRes, permsData] = await Promise.all([
      authApi.getMe().catch(() => null),
      authApi.getPermissions(),
    ]);
    if (meRes && meRes.id) {
      setUser(meRes);
      await secureStorage.setItem('auth_user', JSON.stringify(meRes));
    }
    if (permsData?.permissions) {
      setPermissions(permsData.permissions);
    }
  }, []);

  // Live-sync user role + permissions whenever app returns to foreground so web 권한 관리 / 역할 변경 changes apply immediately
  useEffect(() => {
    if (!token) return;
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        syncSessionFromServer().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [token, syncSessionFromServer]);

  const initAuth = async () => {
    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      setBiometricAvailable(hasHardware && enrolled);

      const bioPref = await secureStorage.getItem(BIOMETRIC_ENABLED_KEY);
      setBiometricEnabledState(bioPref === 'true');

      const savedToken = await secureStorage.getItem('auth_token');
      const savedUser = await secureStorage.getItem('auth_user');
      if (savedToken && savedUser) {
        setToken(savedToken);
        setUser(JSON.parse(savedUser));
        await syncSessionFromServer();
      }
    } catch {
      await secureStorage.removeItem('auth_token');
      await secureStorage.removeItem('auth_user');
      setToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const login = async (email: string, password: string) => {
    const data = await authApi.login(email, password);
    await secureStorage.setItem('auth_token', data.token);
    await secureStorage.setItem('auth_user', JSON.stringify(data.user));
    // Store credentials inside encrypted Keychain/Keystore for optional biometric unlock
    await secureStorage.setItem(BIOMETRIC_CRED_KEY, JSON.stringify({ email, password }));
    setToken(data.token);
    setUser(data.user);
    const permsData = await authApi.getPermissions();
    setPermissions(permsData.permissions);
  };

  const loginWithBiometrics = async (): Promise<boolean> => {
    const raw = await secureStorage.getItem(BIOMETRIC_CRED_KEY);
    if (!raw) return false;
    const authRes = await LocalAuthentication.authenticateAsync({
      promptMessage: 'CARE 보호소 관리 생체 인증 로그인',
      cancelLabel: '취소',
      fallbackLabel: '비밀번호 사용',
    });
    if (!authRes.success) return false;
    const { email, password } = JSON.parse(raw);
    await login(email, password);
    return true;
  };

  const setBiometricEnabled = async (enabled: boolean) => {
    setBiometricEnabledState(enabled);
    await secureStorage.setItem(BIOMETRIC_ENABLED_KEY, enabled ? 'true' : 'false');
    if (!enabled) {
      await secureStorage.removeItem(BIOMETRIC_CRED_KEY);
    }
  };

  const logout = async () => {
    try { await authApi.logout(); } catch {}
    await secureStorage.removeItem('auth_token');
    await secureStorage.removeItem('auth_user');
    setToken(null);
    setUser(null);
    setPermissions(null);
  };

  const refreshPermissions = useCallback(async () => {
    await syncSessionFromServer();
  }, [syncSessionFromServer]);

  return (
    <AuthContext.Provider
      value={{
        user,
        permissions,
        token,
        loading,
        biometricAvailable,
        biometricEnabled,
        login,
        loginWithBiometrics,
        setBiometricEnabled,
        logout,
        refreshPermissions,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
