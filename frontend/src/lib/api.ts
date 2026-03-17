import axios from 'axios';

// 브라우저에서 현재 접속 중인 호스트를 기준으로 API URL을 자동 결정
// localhost → localhost:3001, 192.168.x.x → 192.168.x.x:3001, 도메인 → 도메인:3001
function getApiUrl(): string {
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    return `http://${host}:3001/api`;
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
}

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    // 매 요청마다 현재 호스트 기준으로 baseURL 동적 설정
    config.baseURL = getApiUrl();
    const token = localStorage.getItem('auth_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      document.cookie = 'auth_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT';
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// Auth
export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }).then(r => r.data),
  logout: () => api.post('/auth/logout').then(r => r.data),
  getMe: () => api.get('/auth/me').then(r => r.data),
};

// Shelters
export const sheltersApi = {
  getAll: () => api.get('/shelters').then(r => r.data),
  getById: (id: string) => api.get(`/shelters/${id}`).then(r => r.data),
  create: (data: any) => api.post('/shelters', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/shelters/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/shelters/${id}`).then(r => r.data),
};

// Sections
export const sectionsApi = {
  getByShelter: (shelterId: string) =>
    api.get('/sections', { params: { shelterId } }).then(r => r.data),
  getById: (id: string) => api.get(`/sections/${id}`).then(r => r.data),
  create: (data: any) => api.post('/sections', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/sections/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/sections/${id}`).then(r => r.data),
};

// Cages
export const cagesApi = {
  getBySection: (sectionId: string) =>
    api.get('/cages', { params: { sectionId } }).then(r => r.data),
  getById: (id: string) => api.get(`/cages/${id}`).then(r => r.data),
  create: (data: any) => api.post('/cages', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/cages/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/cages/${id}`).then(r => r.data),
  assignDog: (cageId: string, dogId: string) =>
    api.post(`/cages/${cageId}/assign`, { dogId }).then(r => r.data),
  removeDog: (cageId: string) =>
    api.post(`/cages/${cageId}/remove`).then(r => r.data),
};

// Dogs
export const dogsApi = {
  getAll: (params?: any) => api.get('/dogs', { params }).then(r => r.data),
  getById: (id: string) => api.get(`/dogs/${id}`).then(r => r.data),
  create: (data: any) => api.post('/dogs', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/dogs/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/dogs/${id}`).then(r => r.data),
  sendToHospital: (id: string, data: any) =>
    api.post(`/dogs/${id}/hospital`, data).then(r => r.data),
  returnFromHospital: (id: string, data?: any) =>
    api.post(`/dogs/${id}/return`, data).then(r => r.data),
  adopt: (id: string, data: any) =>
    api.post(`/dogs/${id}/adopt`, data).then(r => r.data),
  getLogs: (id: string) =>
    api.get(`/dogs/${id}/logs`).then(r => r.data),
  transfer: (id: string, data: { newShelterId: string; newSectionId?: string; newCageId?: string }) =>
    api.post(`/dogs/${id}/transfer`, data).then(r => r.data),
  unadopt: (id: string) =>
    api.post(`/dogs/${id}/unadopt`).then(r => r.data),
  getHospitalList: (params?: any) =>
    api.get('/dogs/hospital/list', { params }).then(r => r.data),
};

// Foster (임시 보호)
export const fosterApi = {
  getAll: (params?: any) => api.get('/foster', { params }).then(r => r.data),
  getById: (id: string) => api.get(`/foster/${id}`).then(r => r.data),
  start: (data: any) => api.post('/foster', data).then(r => r.data),
  end: (id: string, data?: any) => api.patch(`/foster/${id}/end`, data || {}).then(r => r.data),
  uploadDocument: (id: string, file: File, name: string) => {
    const form = new FormData();
    form.append('file', file);
    form.append('name', name);
    return api.post(`/foster/${id}/documents`, form, { headers: { 'Content-Type': 'multipart/form-data' } }).then(r => r.data);
  },
  deleteDocument: (id: string, docId: string) =>
    api.delete(`/foster/${id}/documents/${docId}`).then(r => r.data),
};

// Users
export const usersApi = {
  getAll: () => api.get('/users').then(r => r.data),
  getById: (id: string) => api.get(`/users/${id}`).then(r => r.data),
  create: (data: any) => api.post('/users', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/users/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/users/${id}`).then(r => r.data),
};

// Dashboard
export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats').then(r => r.data),
};

// Reports
export const reportsApi = {
  getDogs: (params?: any) => api.get('/reports/dogs', { params }).then(r => r.data),
  getCages: (params?: any) => api.get('/reports/cages', { params }).then(r => r.data),
  getHospital: (params?: any) => api.get('/reports/hospital', { params }).then(r => r.data),
  getAdoption: (params?: any) => api.get('/reports/adoption', { params }).then(r => r.data),
  exportDogs: (params?: any) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const p = new URLSearchParams({ ...(params || {}), ...(token ? { token } : {}) });
    window.open(`${getApiUrl()}/reports/export/dogs?${p}`, '_blank');
  },
  exportCages: (params?: any) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const p = new URLSearchParams({ ...(params || {}), ...(token ? { token } : {}) });
    window.open(`${getApiUrl()}/reports/export/cages?${p}`, '_blank');
  },
  exportHospital: (params?: any) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const p = new URLSearchParams({ ...(params || {}), ...(token ? { token } : {}) });
    window.open(`${getApiUrl()}/reports/export/hospital?${p}`, '_blank');
  },
};

// Content
export const contentApi = {
  getAll: () => api.get('/content').then(r => r.data),
  getAllAuth: () => api.get('/content/all').then(r => r.data),
  create: (data: any) => api.post('/content', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/content/${id}`, data).then(r => r.data),
  delete: (id: string, type?: string) =>
    api.delete(`/content/${id}`, { params: { type } }).then(r => r.data),
};

// Upload
export const uploadApi = {
  uploadImage: (file: File) => {
    const formData = new FormData();
    formData.append('image', file);
    return api.post('/upload/image', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },
};

// Volunteers
export const volunteersApi = {
  submit: (data: any) => api.post('/volunteers', data).then(r => r.data),
  getAll: (params?: any) => api.get('/volunteers', { params }).then(r => r.data),
  updateStatus: (id: string, status: string, notes?: string) =>
    api.patch(`/volunteers/${id}`, { status, notes }).then(r => r.data),
  delete: (id: string) => api.delete(`/volunteers/${id}`).then(r => r.data),
};

// Backup
export const backupApi = {
  list: () => api.get('/backup/list').then(r => r.data),
  create: () => api.post('/backup/create').then(r => r.data),
  download: (filename: string) => {
    const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
    const url = `${getApiUrl()}/backup/download/${filename}${token ? `?token=${token}` : ''}`;
    window.open(url, '_blank');
  },
  restore: (filename: string) => api.post(`/backup/restore/${filename}`).then(r => r.data),
  delete: (filename: string) => api.delete(`/backup/${filename}`).then(r => r.data),
  uploadRestore: (file: File) => {
    const form = new FormData();
    form.append('backup', file);
    return api.post('/backup/upload-restore', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },
};

export default api;
