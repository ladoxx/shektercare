import client from './client';

export const authApi = {
  login: (email: string, password: string) =>
    client.post('/auth/login', { email, password }).then(r => r.data),
  getMe: () =>
    client.get('/auth/me').then(r => r.data),
  logout: () =>
    client.post('/auth/logout').then(r => r.data),
  getPermissions: () =>
    client.get('/permissions/me').then(r => r.data),
};
