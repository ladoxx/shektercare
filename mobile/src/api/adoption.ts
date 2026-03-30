import client from './client';

export const fosterApi = {
  getAll: (params?: any) => client.get('/foster', { params }).then(r => r.data),
  getById: (id: string) => client.get(`/foster/${id}`).then(r => r.data),
  start: (data: any) => client.post('/foster', data).then(r => r.data),
  end: (id: string, data?: any) => client.patch(`/foster/${id}/end`, data || {}).then(r => r.data),
};

export const usersApi = {
  getAll: () => client.get('/users').then(r => r.data),
  create: (data: any) => client.post('/users', data).then(r => r.data),
  update: (id: string, data: any) => client.put(`/users/${id}`, data).then(r => r.data),
  delete: (id: string) => client.delete(`/users/${id}`).then(r => r.data),
};
