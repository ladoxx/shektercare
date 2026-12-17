import client from './client';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: string;
  shelterId?: string | null;
  shelter?: { id: string; name: string } | null;
}

export async function loginApi(email: string, password: string): Promise<{ token: string; user: AuthUser }> {
  const res = await client.post('/auth/login', { email, password });
  return res.data;
}

export async function getMeApi(): Promise<AuthUser> {
  const res = await client.get('/auth/me');
  return res.data?.user || res.data;
}
