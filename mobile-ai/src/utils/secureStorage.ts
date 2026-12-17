import * as SecureStore from 'expo-secure-store';

export const STORAGE_KEYS = {
  TOKEN: 'care_ai_auth_token',
  USER: 'care_ai_auth_user',
  BIOMETRIC_ENABLED: 'care_ai_biometric_enabled',
};

export async function saveSecure(key: string, value: string): Promise<void> {
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    // ignore
  }
}

export async function getSecure(key: string): Promise<string | null> {
  try {
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

export async function deleteSecure(key: string): Promise<void> {
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    // ignore
  }
}
