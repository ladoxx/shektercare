import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/lib/auth';
import { Toaster } from 'react-hot-toast';
import PwaRegister from '@/components/PwaRegister';

function getSiteUrl(): string {
  return process.env.FRONTEND_URL || process.env.NEXT_PUBLIC_SITE_URL || 'https://carekorea.cloud';
}

export const viewport: Viewport = {
  themeColor: '#2d3082',
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};

export async function generateMetadata(): Promise<Metadata> {
  const siteUrl = getSiteUrl();
  const googleVerification =
    process.env.GOOGLE_SITE_VERIFICATION || process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || '';
  const naverVerification =
    process.env.NAVER_SITE_VERIFICATION || process.env.NEXT_PUBLIC_NAVER_SITE_VERIFICATION || '';

  return {
    metadataBase: new URL(siteUrl),
    title: {
      default: '동물권단체 케어 | 구조견 입양·임시보호 · 대모·대부 결연',
      template: '%s | 동물권단체 케어',
    },
    description:
      '사단법인 동물권단체 케어(CARE) 공식 포털. 구조된 아이들의 입양·임시보호 신청과 구조견 대모·대부 결연 후원을 한곳에서 만나보세요.',
    applicationName: '동물권단체 케어',
    keywords: [
      '동물권단체 케어',
      '케어',
      'CARE',
      '유기견 입양',
      '구조견 입양',
      '강아지 입양',
      '임시보호',
      '유기견 임시보호',
      '대모 대부',
      '구조견 결연',
      '유기견 후원',
      '동물보호단체',
      '사지말고 입양하세요',
    ],
    authors: [{ name: '사단법인 동물권단체 케어', url: 'https://animalrights.or.kr/' }],
    creator: '사단법인 동물권단체 케어',
    publisher: '사단법인 동물권단체 케어',
    manifest: '/manifest.json',
    formatDetection: {
      telephone: false,
      date: false,
      email: false,
      address: false,
    },
    alternates: {
      canonical: '/',
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    verification: {
      ...(googleVerification ? { google: googleVerification } : {}),
      ...(naverVerification ? { other: { 'naver-site-verification': naverVerification } } : {}),
    },
    icons: {
      icon: [
        { url: '/favicon.png', sizes: '64x64', type: 'image/png' },
        { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      ],
      apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
    },
    appleWebApp: {
      capable: true,
      title: '케어',
      statusBarStyle: 'default',
    },
    openGraph: {
      type: 'website',
      locale: 'ko_KR',
      url: siteUrl,
      siteName: '동물권단체 케어 (CARE)',
      title: '동물권단체 케어 | 구조견 입양·임시보호 · 대모·대부 결연',
      description:
        '사단법인 동물권단체 케어가 구조한 아이들의 입양·임시보호와 대모·대부 결연 후원을 만나보세요.',
      images: [
        {
          url: '/sponsor/sponsor-hero-poster.jpg',
          width: 1280,
          height: 720,
          alt: '사단법인 동물권단체 케어 — 구조견 입양 및 대모·대부 결연',
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: '동물권단체 케어 | 구조견 입양·임시보호 · 대모·대부 결연',
      description:
        '사단법인 동물권단체 케어가 구조한 아이들의 입양·임시보호와 대모·대부 결연 후원을 만나보세요.',
      images: ['/sponsor/sponsor-hero-poster.jpg'],
    },
  };
}

function buildOrganizationJsonLd(siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'NGO',
        '@id': `${siteUrl}/#organization`,
        name: '사단법인 동물권단체 케어',
        alternateName: ['동물권단체 케어', 'CARE Korea', '케어'],
        url: siteUrl,
        logo: `${siteUrl}/care-logo.png`,
        sameAs: [
          'https://animalrights.or.kr/',
          'https://www.instagram.com/care_korea_official/',
          'https://link.inpock.co.kr/carekorea',
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${siteUrl}/#website`,
        url: siteUrl,
        name: '동물권단체 케어 포털',
        inLanguage: 'ko-KR',
        publisher: { '@id': `${siteUrl}/#organization` },
      },
      {
        '@type': 'ItemList',
        '@id': `${siteUrl}/#sitenav`,
        name: '주요 메뉴',
        itemListElement: [
          {
            '@type': 'SiteNavigationElement',
            position: 1,
            name: '입양·임시보호 모집',
            description: '구조된 아이들의 입양 및 임시보호 신청',
            url: `${siteUrl}/adopt`,
          },
          {
            '@type': 'SiteNavigationElement',
            position: 2,
            name: '대모·대부 결연 후원',
            description: '케어 구조견과의 대모·대부 결연 및 정기·일시후원',
            url: `${siteUrl}/sponsor`,
          },
        ],
      },
    ],
  };
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const organizationJsonLd = buildOrganizationJsonLd(getSiteUrl());
  return (
    <html lang="ko" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Noto+Sans+KR:wght@400;500;600;700;800&family=Noto+Serif+KR:wght@400;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body
        suppressHydrationWarning
        style={{ fontFamily: "'Noto Sans KR', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif" }}
      >
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd).replace(/</g, '\\u003c') }}
        />
        <AuthProvider>
          <PwaRegister />
          {children}
          <Toaster
            position="top-center"
            toastOptions={{
              duration: 3000,
              style: {
                background: '#363636',
                color: '#fff',
              },
            }}
          />
        </AuthProvider>
      </body>
    </html>
  );
}
