import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// VPS/Domain backend URL — production
// Sunucu IP veya domain değişirse buradan güncelleyin
export const API_BASE_URL = 'http://192.168.200.177:3001/api';

// Web sitesi base URL — QR kod içeriği bu URL'ye yönlendirir
// Domain varsa: 'https://sheltercare.example.com'
export const WEB_BASE_URL = 'http://192.168.200.177:3000';

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

client.interceptors.request.use(async (config) => {
  const token = await AsyncStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.response?.status === 401) {
      await AsyncStorage.removeItem('auth_token');
      await AsyncStorage.removeItem('auth_user');
    }
    return Promise.reject(error);
  }
);

export default client;
