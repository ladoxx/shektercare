import axios from 'axios';
import { secureStorage } from '../utils/secureStorage';

export const WEB_BASE_URL = 'https://carekorea.cloud';
export const API_BASE_URL = `${WEB_BASE_URL}/api`;

export function resolveMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('http://') || url.startsWith('https://')) return url;
  if (url.startsWith('/')) return `${WEB_BASE_URL}${url}`;
  return `${WEB_BASE_URL}/${url}`;
}

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  timeout: 20000,
});

client.interceptors.request.use(async (config) => {
  const token = await secureStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onUnauthorizedListener: (() => void) | null = null;
export function setUnauthorizedListener(listener: (() => void) | null) {
  onUnauthorizedListener = listener;
}

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      await secureStorage.removeItem('auth_token');
      await secureStorage.removeItem('auth_user');
      onUnauthorizedListener?.();
    }
    return Promise.reject(error);
  }
);

export default client;
