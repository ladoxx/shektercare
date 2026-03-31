import { API_BASE_URL } from '../api/client';

const SERVER_BASE = API_BASE_URL.replace('/api', '');

/**
 * Backend'den gelen photo veya photoUrl alanını tam URL'e çevirir.
 * Backend: photo = '/uploads/dogs/xxx.jpg'  (relative)
 * Mobil: SERVER_BASE + photo = 'http://192.168.x.x:3001/uploads/dogs/xxx.jpg'
 */
export function getDogPhotoUrl(dog: { photo?: string | null; photoUrl?: string | null } | null | undefined): string | null {
  if (!dog) return null;
  const raw = dog.photo || dog.photoUrl;
  if (!raw) return null;
  if (raw.startsWith('http')) return raw;
  return `${SERVER_BASE}${raw}`;
}
