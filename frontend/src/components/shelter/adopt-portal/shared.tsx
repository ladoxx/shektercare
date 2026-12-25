'use client';

import React from 'react';

export interface AnimalFormState {
  id?: string;
  dogId?: string | null;
  name: string;
  species: string;
  sex: string;
  age: string;
  weight: string;
  status: string;
  lead: string;
  traits: string;
  health: string;
  story: string;
  family: string;
  video: string;
  videos?: string[];
  photos: string[];
}

export const EMPTY_ANIMAL: AnimalFormState = {
  name: '',
  species: '강아지',
  sex: '여아',
  age: '',
  weight: '',
  status: '임시보호·입양 모집',
  lead: '',
  traits: '',
  health: '',
  story: '',
  family: '',
  video: '',
  videos: [],
  photos: [],
};

export const INPUT_CLS =
  'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500 transition-colors';

export const LABEL_CLS = 'block text-xs font-semibold text-gray-700 mb-1.5';

export function StatusBadge({ status }: { status: string }) {
  const cls =
    status === '긴급 임시보호' || status === '보류' || status === '불가'
      ? 'bg-red-50 text-red-700 border-red-200'
      : status === '입양 완료' || status === '인계 완료' || status === '승인' || status === '최종 승인'
      ? 'bg-green-50 text-green-700 border-green-200'
      : status === '임시보호 중'
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : status === '비공개'
      ? 'bg-gray-100 text-gray-600 border-gray-200'
      : 'bg-korean-50 text-korean-700 border-korean-200';

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${cls}`}
    >
      {status}
    </span>
  );
}
