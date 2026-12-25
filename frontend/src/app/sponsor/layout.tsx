import type { Metadata } from 'next';
import React from 'react';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carekorea.cloud';

export const metadata: Metadata = {
  title: '대모·대부 결연 후원',
  description:
    '케어 구조견과의 대모·대부 결연. 위태로운 현장에서 구조된 아이들이 평생 가족을 만날 때까지 정기후원 및 일시후원으로 곁을 지켜주세요.',
  keywords: [
    '대모 대부',
    '구조견 결연',
    '유기견 후원',
    '강아지 후원',
    '정기후원',
    '구조예금',
    '동물권단체 케어 후원',
    '케어 대모 대부',
  ],
  alternates: {
    canonical: '/sponsor',
  },
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    url: `${SITE_URL}/sponsor`,
    siteName: '동물권단체 케어 (CARE)',
    title: '대모·대부 결연 후원 | 동물권단체 케어',
    description:
      '케어 구조견과의 대모·대부 결연. 구조된 아이들이 평생 가족을 만날 때까지 따뜻한 버팀목이 되어주세요.',
    images: [
      {
        url: '/sponsor/sponsor-hero-poster.jpg',
        width: 1280,
        height: 720,
        alt: '동물권단체 케어 구조견과의 대모·대부 결연',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '대모·대부 결연 후원 | 동물권단체 케어',
    description:
      '케어 구조견과의 대모·대부 결연. 구조된 아이들이 평생 가족을 만날 때까지 따뜻한 버팀목이 되어주세요.',
    images: ['/sponsor/sponsor-hero-poster.jpg'],
  },
};

const SPONSOR_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'CollectionPage',
      '@id': `${SITE_URL}/sponsor#webpage`,
      url: `${SITE_URL}/sponsor`,
      name: '대모·대부 결연 후원 | 동물권단체 케어',
      description: '케어 구조견과의 대모·대부 결연 및 정기·일시후원 안내',
      inLanguage: 'ko-KR',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '동물권단체 케어 홈', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: '대모·대부 결연 후원', item: `${SITE_URL}/sponsor` },
      ],
    },
  ],
};

export default function SponsorLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(SPONSOR_JSON_LD).replace(/</g, '\\u003c') }}
      />
      {children}
    </>
  );
}
