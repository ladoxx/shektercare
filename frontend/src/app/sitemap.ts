import type { MetadataRoute } from 'next';

export const dynamic = 'force-dynamic';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carekorea.cloud';
const INTERNAL_API = process.env.INTERNAL_API_URL || 'http://127.0.0.1:3001/api';

async function fetchJsonSafe(url: string): Promise<any | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    const res = await fetch(url, {
      signal: controller.signal,
      next: { revalidate: 300 },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date();
  const entries: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/adopt`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/sponsor`,
      lastModified: now,
      changeFrequency: 'daily',
      priority: 0.95,
    },
  ];

  const [adoptData, sponsorData] = await Promise.all([
    fetchJsonSafe(`${INTERNAL_API}/adopt-portal/public/animals`),
    fetchJsonSafe(`${INTERNAL_API}/sponsor-portal/public/posts`),
  ]);

  if (Array.isArray(adoptData?.animals)) {
    for (const animal of adoptData.animals) {
      if (!animal?.id) continue;
      entries.push({
        url: `${SITE_URL}/adopt?animal=${encodeURIComponent(animal.id)}`,
        lastModified: animal.updatedAt ? new Date(animal.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.8,
      });
    }
  }

  if (Array.isArray(sponsorData?.posts)) {
    for (const post of sponsorData.posts) {
      if (!post?.id) continue;
      entries.push({
        url: `${SITE_URL}/sponsor?post=${encodeURIComponent(post.id)}`,
        lastModified: post.updatedAt ? new Date(post.updatedAt) : now,
        changeFrequency: 'weekly',
        priority: 0.85,
      });
    }
  }

  return entries;
}
