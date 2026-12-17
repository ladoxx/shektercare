import axios from 'axios';
import { getSecure, deleteSecure, STORAGE_KEYS } from '../utils/secureStorage';

export const WEB_BASE_URL = 'https://carekorea.cloud';
export const API_BASE_URL = `${WEB_BASE_URL}/api`;

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => unauthorizedListeners.delete(listener);
}

const client = axios.create({
  baseURL: API_BASE_URL,
  timeout: 20000,
  headers: {
    'Content-Type': 'application/json',
  },
});

client.interceptors.request.use(async (config) => {
  const token = await getSecure(STORAGE_KEYS.TOKEN);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error?.response?.status === 401) {
      await deleteSecure(STORAGE_KEYS.TOKEN);
      await deleteSecure(STORAGE_KEYS.USER);
      unauthorizedListeners.forEach((fn) => fn());
    }
    return Promise.reject(error);
  }
);

export function resolveImageUrl(photo?: string | null): string | null {
  if (!photo) return null;
  if (photo.startsWith('http://') || photo.startsWith('https://')) return photo;
  return `${WEB_BASE_URL}${photo.startsWith('/') ? '' : '/'}${photo}`;
}

export default client;
