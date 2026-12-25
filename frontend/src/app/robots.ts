import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carekorea.cloud';

export default function robots(): MetadataRoute.Robots {
  const disallowed = [
    '/shelter/',
    '/login',
    '/forgot-password',
    '/reset-password',
    '/adopt-admin',
    '/api/',
  ];

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/adopt', '/sponsor'],
        disallow: disallowed,
      },
      {
        userAgent: 'Googlebot',
        allow: ['/', '/adopt', '/sponsor'],
        disallow: disallowed,
      },
      {
        // Naver Search Advisor official crawler
        userAgent: 'Yeti',
        allow: ['/', '/adopt', '/sponsor'],
        disallow: disallowed,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
