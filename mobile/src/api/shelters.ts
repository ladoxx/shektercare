import client from './client';

export const sheltersApi = {
  getAll: () => client.get('/shelters').then(r => r.data),
  getById: (id: string) => client.get(`/shelters/${id}`).then(r => r.data),
  create: (data: any) => client.post('/shelters', data).then(r => r.data),
  update: (id: string, data: any) => client.put(`/shelters/${id}`, data).then(r => r.data),
  delete: (id: string) => client.delete(`/shelters/${id}`).then(r => r.data),
};

export const sectionsApi = {
  getByShelter: (shelterId: string) =>
    client.get('/sections', { params: { shelterId } }).then(r => r.data),
  create: (data: any) => client.post('/sections', data).then(r => r.data),
  update: (id: string, data: any) => client.put(`/sections/${id}`, data).then(r => r.data),
  delete: (id: string) => client.delete(`/sections/${id}`).then(r => r.data),
};

export const cagesApi = {
  getBySection: (sectionId: string) =>
    client.get('/cages', { params: { sectionId } }).then(r => r.data),
  update: (id: string, data: any) => client.put(`/cages/${id}`, data).then(r => r.data),
  assignDog: (cageId: string, dogId: string) =>
    client.post(`/cages/${cageId}/assign`, { dogId }).then(r => r.data),
  removeDog: (cageId: string) =>
    client.post(`/cages/${cageId}/remove`).then(r => r.data),
};
