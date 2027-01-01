import axios from 'axios';

// 브라우저에서는 Next.js rewrite / Nginx를 통해 동일 출처(/api)로 통신하여 HttpOnly 쿠키를 안전하게 전송
function getApiUrl(): string {
  if (typeof window !== 'undefined') {
    return '/api';
  }
  return process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
}

const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api',
  headers: {
    'Content-Type': 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (typeof window !== 'undefined') {
    config.baseURL = getApiUrl();
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && typeof window !== 'undefined') {
      if (window.location.pathname.startsWith('/shelter') && !window.location.pathname.includes('/login')) {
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
  updateProfile: (data: { name: string; email: string }) =>
    api.put('/auth/profile', data).then(r => r.data),
  changePassword: (data: { currentPassword: string; newPassword: string }) =>
    api.put('/auth/change-password', data).then(r => r.data),
};

// Shelters
export const sheltersApi = {
  getAll: () => api.get('/shelters').then(r => r.data),
  getById: (id: string) => api.get(`/shelters/${id}`).then(r => r.data),
  create: (data: any) => api.post('/shelters', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/shelters/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/shelters/${id}`).then(r => r.data),
  getMedications: (id: string) => api.get(`/shelters/${encodeURIComponent(id)}/medications`).then(r => r.data),
  saveMedications: (id: string, medications: any[]) =>
    api.put(`/shelters/${encodeURIComponent(id)}/medications`, { medications }).then(r => r.data),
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
  removeDog: (cageId: string, dogId?: string) =>
    api.post(`/cages/${cageId}/remove`, dogId ? { dogId } : {}).then(r => r.data),
};

// Dogs
export const dogsApi = {
  getAll: (params?: any) => api.get('/dogs', { params }).then(r => r.data),
  getById: (id: string) => api.get(`/dogs/${id}`).then(r => r.data),
  create: (data: any) => api.post('/dogs', data).then(r => r.data),
  bulkCreate: (data: { shelterId: string; dogs: any[] }) =>
    api.post('/dogs/bulk', data).then(r => r.data),
  bulkAction: (data: { action: 'status' | 'transfer' | 'delete'; dogIds: string[]; status?: string; newShelterId?: string }) =>
    api.post('/dogs/bulk-action', data).then(r => r.data),
  update: (id: string, data: any) => api.put(`/dogs/${id}`, data).then(r => r.data),
  delete: (id: string) => api.delete(`/dogs/${id}`).then(r => r.data),
  sendToHospital: (id: string, data: any) =>
    api.post(`/dogs/${id}/hospital`, data).then(r => r.data),
  returnFromHospital: (id: string, data?: any) =>
    api.post(`/dogs/${id}/return`, data).then(r => r.data),
  uploadMedicalFiles: (id: string, files: File[]) => {
    const formData = new FormData();
    files.forEach(f => formData.append('files', f));
    return api.post(`/dogs/${id}/hospital-records/upload`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then(r => r.data);
  },
  createHospitalRecord: (id: string, data: any) =>
    api.post(`/dogs/${id}/hospital-records`, data).then(r => r.data),
  updateHospitalRecord: (id: string, recordId: string, data: any) =>
    api.put(`/dogs/${id}/hospital-records/${recordId}`, data).then(r => r.data),
  deleteHospitalRecord: (id: string, recordId: string) =>
    api.delete(`/dogs/${id}/hospital-records/${recordId}`).then(r => r.data),
  adopt: (id: string, data: any) =>
    api.post(`/dogs/${id}/adopt`, data).then(r => r.data),
  getLogs: (id: string) =>
    api.get(`/dogs/${id}/logs`).then(r => r.data),
  transfer: (id: string, data: { newShelterId: string; newSectionId?: string; newCageId?: string }) =>
    api.post(`/dogs/${id}/transfer`, data).then(r => r.data),
  unadopt: (id: string, data?: { sectionId?: string; cageId?: string }) =>
    api.post(`/dogs/${id}/unadopt`, data || {}).then(r => r.data),
  deceased: (id: string, data: { reason?: string; notes?: string; deceasedDate?: string }) =>
    api.post(`/dogs/${id}/deceased`, data).then(r => r.data),
  toggleFosterEligible: (id: string, fosterEligible: boolean) =>
    api.patch(`/dogs/${id}/foster-eligible`, { fosterEligible }).then(r => r.data),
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

// Permissions
export const permissionsApi = {
  getMe: () => api.get('/permissions/me').then(r => r.data),
  getUsers: () => api.get('/permissions/users').then(r => r.data),
  getUser: (userId: string) => api.get(`/permissions/${userId}`).then(r => r.data),
  update: (userId: string, permissions: Record<string, boolean>, note?: string) =>
    api.put(`/permissions/${userId}`, { permissions, note }).then(r => r.data),
  reset: (userId: string) => api.post(`/permissions/${userId}/reset`).then(r => r.data),
  getLogs: (params?: any) => api.get('/permissions/logs/all', { params }).then(r => r.data),
  getTemplates: () => api.get('/permissions/templates/list').then(r => r.data),
  createTemplate: (data: any) => api.post('/permissions/templates', data).then(r => r.data),
  updateTemplate: (id: string, data: any) => api.put(`/permissions/templates/${id}`, data).then(r => r.data),
  deleteTemplate: (id: string) => api.delete(`/permissions/templates/${id}`).then(r => r.data),
  applyTemplate: (userId: string, templateId: string) =>
    api.post(`/permissions/${userId}/apply-template`, { templateId }).then(r => r.data),
  applyTemplateBulk: (templateId: string, data: { userIds?: string[]; role?: string }) =>
    api.post(`/permissions/templates/${templateId}/apply-bulk`, data).then(r => r.data),
  getRoleDefaults: () => api.get('/permissions/role-defaults').then(r => r.data),
  updateRoleDefaults: (rolePermissions: Record<string, any>) =>
    api.put('/permissions/role-defaults', { rolePermissions }).then(r => r.data),
};

// Dashboard
export const dashboardApi = {
  getStats: () => api.get('/dashboard/stats').then(r => r.data),
};

// Reports
const downloadBlob = async (url: string, filename: string, params?: Record<string, string>) => {
  const query = params ? '?' + new URLSearchParams(params).toString() : '';
  const res = await fetch(`${url}${query}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('다운로드 실패');
  const blob = await res.blob();
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
};

export const reportsApi = {
  getDogs: (params?: any) => api.get('/reports/dogs', { params }).then(r => r.data),
  getCages: (params?: any) => api.get('/reports/cages', { params }).then(r => r.data),
  getHospital: (params?: any) => api.get('/reports/hospital', { params }).then(r => r.data),
  getAdoption: (params?: any) => api.get('/reports/adoption', { params }).then(r => r.data),
  exportDogs: (params?: any) =>
    downloadBlob(`${getApiUrl()}/reports/export/dogs`, 'dogs_report.xlsx', params),
  exportCages: (params?: any) =>
    downloadBlob(`${getApiUrl()}/reports/export/cages`, 'cages_report.xlsx', params),
  exportHospital: (params?: any) =>
    downloadBlob(`${getApiUrl()}/reports/export/hospital`, 'hospital_report.xlsx', params),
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

// Client-side image compression for high-res mobile camera photos (shrinks >1.5MB photos to <=1600px JPEG)
async function compressImageForUpload(file: File): Promise<File> {
  if (typeof window === 'undefined' || !file.type.startsWith('image/') || file.type === 'image/gif') {
    return file;
  }
  if (file.size <= 1.5 * 1024 * 1024 && /\.(jpe?g|png|webp)$/i.test(file.name)) {
    return file;
  }
  try {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objectUrl;
      });
      const maxDim = 1600;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const width = Math.max(1, Math.round((img.naturalWidth || 1) * scale));
      const height = Math.max(1, Math.round((img.naturalHeight || 1) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return file;
      ctx.drawImage(img, 0, 0, width, height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      if (!blob) return file;
      const base = file.name.replace(/\.[^.]+$/, '') || 'photo';
      return new File([blob], `${base}.jpg`, { type: 'image/jpeg' });
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  } catch {
    return file;
  }
}

// Upload
export const uploadApi = {
  uploadImage: async (file: File, dogId?: string) => {
    const prepared = await compressImageForUpload(file);
    const formData = new FormData();
    formData.append('image', prepared, prepared.name || 'photo.jpg');
    return api.post('/upload/image', formData, {
      params: dogId ? { dogId } : undefined,
      headers: { 'Content-Type': undefined },
    }).then(r => r.data);
  },
  rotateImage: (filename: string, degrees: 90 | 180 | 270) =>
    api.post('/upload/rotate', { filename, degrees }).then(r => r.data),
};

// Volunteers
export const volunteersApi = {
  submit: (data: any) => api.post('/volunteers', data).then(r => r.data),
  getAll: (params?: any) => api.get('/volunteers', { params }).then(r => r.data),
  updateStatus: (id: string, status: string, notes?: string) =>
    api.patch(`/volunteers/${id}`, { status, notes }).then(r => r.data),
  delete: (id: string) => api.delete(`/volunteers/${id}`).then(r => r.data),
};

// CARE ADOPT Portal & Workspace
export const adoptPortalApi = {
  // Public
  getPublicAnimals: () => api.get('/adopt-portal/public/animals').then(r => r.data),
  getPublicAnimal: (id: string) => api.get(`/adopt-portal/public/animals/${encodeURIComponent(id)}`).then(r => r.data),
  getPublicFormConfig: () => api.get('/adopt-portal/public/form-config').then(r => r.data),
  submitApplication: (data: any) => api.post('/adopt-portal/public/applications', data).then(r => r.data),
  // Workspace (Auth required)
  getWorkspace: () => api.get('/adopt-portal/workspace').then(r => r.data),
  saveFormConfig: (type: 'adopt' | 'foster', data: { intro: string; groups: any[] }) =>
    api.put(`/adopt-portal/form-config/${type}`, data).then(r => r.data),
  resetFormConfig: (type: 'adopt' | 'foster') =>
    api.delete(`/adopt-portal/form-config/${type}`).then(r => r.data),
  createAnimal: (data: any) => api.post('/adopt-portal/animals', data).then(r => r.data),
  importDog: (dogId: string, selectedPhotos?: string[]) =>
    api.post('/adopt-portal/animals/import-dog', {
      dogId,
      ...(selectedPhotos ? { selectedPhotos } : {}),
    }).then(r => r.data),
  updateAnimal: (id: string, data: any) => api.put(`/adopt-portal/animals/${id}`, data).then(r => r.data),
  deleteAnimal: (id: string) => api.delete(`/adopt-portal/animals/${id}`).then(r => r.data),
  updateApplication: (id: string, data: any) => api.put(`/adopt-portal/applications/${id}`, data).then(r => r.data),
  deleteApplication: (id: string) => api.delete(`/adopt-portal/applications/${id}`).then(r => r.data),
  downloadApplicationPdf: (id: string, filename: string) =>
    downloadBlob(`${getApiUrl()}/adopt-portal/applications/${encodeURIComponent(id)}/pdf`, filename),
  finishHandoff: (id: string, data: any) => api.post(`/adopt-portal/applications/${id}/finish-handoff`, data).then(r => r.data),
  createNote: (data: any) => api.post('/adopt-portal/notes', data).then(r => r.data),
  createTask: (data: any) => api.post('/adopt-portal/tasks', data).then(r => r.data),
  completeTask: (id: string, data: any) => api.post(`/adopt-portal/tasks/${id}/complete`, data).then(r => r.data),
  deleteTask: (id: string) => api.delete(`/adopt-portal/tasks/${id}`).then(r => r.data),
};

// CARE SPONSOR Portal (대모·대부 관리)
export const sponsorPortalApi = {
  getPublicPosts: () => api.get('/sponsor-portal/public/posts').then(r => r.data),
  getPublicPost: (id: string) => api.get(`/sponsor-portal/public/posts/${encodeURIComponent(id)}`).then(r => r.data),
  getAdminPosts: () => api.get('/sponsor-portal/posts').then(r => r.data),
  getSettings: () => api.get('/sponsor-portal/settings').then(r => r.data),
  updateSettings: (data: any) => api.put('/sponsor-portal/settings', data).then(r => r.data),
  createPost: (data: any) => api.post('/sponsor-portal/posts', data).then(r => r.data),
  importDog: (dogId: string, selectedPhotos?: string[]) =>
    api.post('/sponsor-portal/posts/import-dog', {
      dogId,
      ...(selectedPhotos ? { selectedPhotos } : {}),
    }).then(r => r.data),
  updatePost: (id: string, data: any) => api.put(`/sponsor-portal/posts/${id}`, data).then(r => r.data),
  pinPost: (id: string) => api.put(`/sponsor-portal/posts/${id}/pin`).then(r => r.data),
  deletePost: (id: string) => api.delete(`/sponsor-portal/posts/${id}`).then(r => r.data),
  uploadMedia: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/sponsor-portal/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      timeout: 120000,
    }).then(r => r.data);
  },
};

// Backup
export const backupApi = {
  list: () => api.get('/backup/list').then(r => r.data),
  create: () => api.post('/backup/create').then(r => r.data),
  prune: () => api.post('/backup/prune').then(r => r.data),
  download: (filename: string) =>
    downloadBlob(`${getApiUrl()}/backup/download/${encodeURIComponent(filename)}`, filename),
  restore: (filename: string) => api.post(`/backup/restore/${encodeURIComponent(filename)}`).then(r => r.data),
  delete: (filename: string) => api.delete(`/backup/${encodeURIComponent(filename)}`).then(r => r.data),
  uploadRestore: async (file: File, onProgress?: (pct: number) => void) => {
    const CHUNK_SIZE = 4 * 1024 * 1024; // 4MB chunks (passes under 10MB Nginx limit cleanly)
    if (file.size <= CHUNK_SIZE) {
      const form = new FormData();
      form.append('backup', file);
      const res = await fetch(`${getApiUrl()}/backup/upload-restore`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: form,
      });
      const text = await res.text();
      let data: any = {};
      try { data = JSON.parse(text); } catch {}
      if (!res.ok) throw new Error(data.error || `복원 실패 (HTTP ${res.status})`);
      onProgress?.(100);
      return data;
    }

    const uploadId = `up_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

    for (let i = 0; i < totalChunks; i++) {
      const slice = file.slice(i * CHUNK_SIZE, Math.min(file.size, (i + 1) * CHUNK_SIZE));
      const form = new FormData();
      form.append('uploadId', uploadId);
      form.append('chunkIndex', String(i));
      form.append('chunk', slice, `chunk_${i}`);
      const res = await fetch(`${getApiUrl()}/backup/upload-chunk`, {
        method: 'POST',
        headers: { 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: form,
      });
      if (!res.ok) {
        let msg = `업로드 실패 (HTTP ${res.status})`;
        try { const d = await res.json(); if (d?.error) msg = d.error; } catch {}
        throw new Error(msg);
      }
      onProgress?.(Math.round(((i + 1) / totalChunks) * 90));
    }

    const completeRes = await fetch(`${getApiUrl()}/backup/upload-complete`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
      },
      body: JSON.stringify({ uploadId, filename: file.name, totalChunks }),
    });
    const text = await completeRes.text();
    let data: any = {};
    try { data = JSON.parse(text); } catch {}
    if (!completeRes.ok) {
      throw new Error(data.error || `병합 및 복원 실패 (HTTP ${completeRes.status})`);
    }
    onProgress?.(100);
    return data;
  },
};

export default api;
