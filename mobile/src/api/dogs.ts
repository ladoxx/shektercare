import client from './client';
import { API_BASE_URL } from './client';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const dogsApi = {
  getAll: (params?: any) =>
    client.get('/dogs', { params }).then(r => r.data),
  getById: (id: string) =>
    client.get(`/dogs/${id}`).then(r => r.data),
  create: (data: any) =>
    client.post('/dogs', data).then(r => r.data),
  update: (id: string, data: any) =>
    client.put(`/dogs/${id}`, data).then(r => r.data),
  delete: (id: string) =>
    client.delete(`/dogs/${id}`).then(r => r.data),
  getLogs: (id: string) =>
    client.get(`/dogs/${id}/logs`).then(r => r.data),
  getHospitalList: (params?: any) =>
    client.get('/dogs/hospital/list', { params }).then(r => r.data),
  sendToHospital: (id: string, data: any) =>
    client.post(`/dogs/${id}/hospital`, data).then(r => r.data),
  returnFromHospital: (id: string, data?: any) =>
    client.post(`/dogs/${id}/return`, data || {}).then(r => r.data),
  adopt: (id: string, data: any) =>
    client.post(`/dogs/${id}/adopt`, data).then(r => r.data),
  transfer: (id: string, data: any) =>
    client.post(`/dogs/${id}/transfer`, data).then(r => r.data),
  deceased: (id: string, data: any) =>
    client.post(`/dogs/${id}/deceased`, data).then(r => r.data),
  toggleFosterEligible: (id: string, fosterEligible: boolean) =>
    client.patch(`/dogs/${id}/foster-eligible`, { fosterEligible }).then(r => r.data),

  // Fotoğraf yükleme (kamera veya galeri)
  uploadPhoto: async (id: string, uri: string) => {
    const token = await AsyncStorage.getItem('auth_token');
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
        'Content-Type': 'multipart/form-data',
      },
      body: formData,
    });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok) throw new Error(uploadData.error || '업로드 실패');

    // Dönen URL'i köpek kaydına işle
    return client.put(`/dogs/${id}`, { photoUrl: uploadData.url }).then(r => r.data);
  },
};
