import client, { API_BASE_URL } from './client';
import { secureStorage } from '../utils/secureStorage';

export const dogsApi = {
  getAll: (params?: any) => client.get('/dogs', { params }).then((r) => r.data),
  getById: (id: string) => client.get(`/dogs/${id}`).then((r) => r.data),
  create: (data: any) => client.post('/dogs', data).then((r) => r.data),
  update: (id: string, data: any) => client.put(`/dogs/${id}`, data).then((r) => r.data),
  delete: (id: string) => client.delete(`/dogs/${id}`).then((r) => r.data),
  getLogs: (id: string) => client.get(`/dogs/${id}/logs`).then((r) => r.data),
  getHospitalList: (params?: any) => client.get('/dogs/hospital/list', { params }).then((r) => r.data),
  sendToHospital: (id: string, data: any) => client.post(`/dogs/${id}/hospital`, data).then((r) => r.data),
  returnFromHospital: (id: string, data?: any) => client.post(`/dogs/${id}/return`, data || {}).then((r) => r.data),
  adopt: (id: string, data: any) => client.post(`/dogs/${id}/adopt`, data).then((r) => r.data),
  transfer: (id: string, data: any) => client.post(`/dogs/${id}/transfer`, data).then((r) => r.data),
  deceased: (id: string, data: any) => client.post(`/dogs/${id}/deceased`, data).then((r) => r.data),
  toggleFosterEligible: (id: string, fosterEligible: boolean) =>
    client.patch(`/dogs/${id}/foster-eligible`, { fosterEligible }).then((r) => r.data),

  // Hospital & Lab Records (병원·검사)
  getHospitalRecords: (dogId: string) =>
    client.get(`/dogs/${dogId}/hospital-records`).then((r) => r.data),
  addHospitalRecord: (dogId: string, data: any) =>
    client.post(`/dogs/${dogId}/hospital-records`, data).then((r) => r.data),
  deleteHospitalRecord: (dogId: string, recordId: string) =>
    client.delete(`/dogs/${dogId}/hospital-records/${recordId}`).then((r) => r.data),

  uploadPhoto: async (id: string, uri: string) => {
    const token = await secureStorage.getItem('auth_token');
    const formData = new FormData();
    formData.append('image', {
      uri,
      type: 'image/jpeg',
      name: `dog_${id}_${Date.now()}.jpg`,
    } as any);

    const uploadRes = await fetch(`${API_BASE_URL}/upload/image`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: formData,
    });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(uploadData.error || '업로드 실패');

    return client.put(`/dogs/${id}`, { photo: uploadData.url }).then((r) => r.data);
  },

  uploadMedicalPhoto: async (dogId: string, uri: string): Promise<{ url: string; name: string }> => {
    const token = await secureStorage.getItem('auth_token');
    const formData = new FormData();
    formData.append('files', {
      uri,
      type: 'image/jpeg',
      name: `medical_${dogId}_${Date.now()}.jpg`,
    } as any);

    const uploadRes = await fetch(`${API_BASE_URL}/dogs/${dogId}/hospital-records/upload`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: formData,
    });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(uploadData.error || '서류 업로드 실패');
    const first = Array.isArray(uploadData.files) ? uploadData.files[0] : uploadData;
    return { url: first?.url || '', name: first?.name || '검사 사진' };
  },
};

export const adoptPortalApi = {
  getWorkspace: () => client.get('/adopt-portal/workspace').then((r) => r.data),
  updateApplication: (id: string, data: any) =>
    client.put(`/adopt-portal/applications/${id}`, data).then((r) => r.data),
  importDog: (dogId: string) =>
    client.post('/adopt-portal/animals/import-dog', { dogId }).then((r) => r.data),
};
