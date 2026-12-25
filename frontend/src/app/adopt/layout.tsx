import type { Metadata } from 'next';
import React from 'react';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://carekorea.cloud';

export const metadata: Metadata = {
  title: '입양·임시보호 모집',
  description:
    '사단법인 동물권단체 케어가 구조한 아이들의 입양 및 임시보호 신청 페이지입니다. 평생의 가족을 기다리는 구조견들을 만나보세요.',
  keywords: [
    '유기견 입양',
    '구조견 입양',
    '강아지 입양',
    '임시보호 신청',
    '긴급 임시보호',
    '동물권단체 케어 입양',
    'CARE ADOPT',
  ],
  alternates: {
    canonical: '/adopt',
  },
  openGraph: {
    type: 'website',
    locale: 'ko_KR',
    url: `${SITE_URL}/adopt`,
    siteName: '동물권단체 케어 (CARE)',
    title: '입양·임시보호 모집 | 동물권단체 케어',
    description:
      '케어가 구조한 아이들이 새로운 가족과 따뜻한 임시보호 가정을 기다리고 있습니다.',
    images: [
      {
        url: '/home/adopt-banner.jpg',
        width: 1280,
        height: 720,
        alt: '동물권단체 케어 입양·임시보호 모집',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: '입양·임시보호 모집 | 동물권단체 케어',
    description:
      '케어가 구조한 아이들이 새로운 가족과 따뜻한 임시보호 가정을 기다리고 있습니다.',
    images: ['/home/adopt-banner.jpg'],
  },
};

const ADOPT_JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'CollectionPage',
      '@id': `${SITE_URL}/adopt#webpage`,
      url: `${SITE_URL}/adopt`,
      name: '입양·임시보호 모집 | 동물권단체 케어',
      description: '사단법인 동물권단체 케어 구조견 입양 및 임시보호 신청 포털',
      inLanguage: 'ko-KR',
      isPartOf: { '@id': `${SITE_URL}/#website` },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: '동물권단체 케어 홈', item: SITE_URL },
        { '@type': 'ListItem', position: 2, name: '입양·임시보호 모집', item: `${SITE_URL}/adopt` },
      ],
    },
  ],
};

export default function AdoptLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(ADOPT_JSON_LD).replace(/</g, '\\u003c') }}
      />
      {children}
    </>
  );
}
