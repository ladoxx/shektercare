import client from './client';
import { ShelterMedicationItem } from '../types';

export const sheltersApi = {
  getAll: () => client.get('/shelters').then((r) => r.data),
  getById: (id: string) => client.get(`/shelters/${id}`).then((r) => r.data),
  create: (data: any) => client.post('/shelters', data).then((r) => r.data),
  update: (id: string, data: any) => client.put(`/shelters/${id}`, data).then((r) => r.data),
  delete: (id: string) => client.delete(`/shelters/${id}`).then((r) => r.data),
  getMedications: (id: string): Promise<{ medications: ShelterMedicationItem[] }> =>
    client.get(`/shelters/${id}/medications`).then((r) => r.data),
  saveMedications: (id: string, medications: ShelterMedicationItem[]): Promise<{ medications: ShelterMedicationItem[] }> =>
    client.put(`/shelters/${id}/medications`, { medications }).then((r) => r.data),
};
