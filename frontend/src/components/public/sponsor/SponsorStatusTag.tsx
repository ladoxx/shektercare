'use client';

import React from 'react';

export type SponsorStatus = '긴급 구조 · 치료' | '치료 · 회복 중' | '장기 보호';

export const SPONSOR_STATUSES: SponsorStatus[] = [
  '긴급 구조 · 치료',
  '치료 · 회복 중',
  '장기 보호',
];

interface SponsorStatusTagProps {
  status: string;
  overlay?: boolean;
  onDark?: boolean;
}

export default function SponsorStatusTag({
  status,
  overlay = false,
  onDark = false,
}: SponsorStatusTagProps) {
  let cls = 'bg-[#eef0f7] text-[#2d3082] ring-1 ring-[#d5d9eb]';
  let dotCls = 'bg-[#2d3082]';

  if (onDark) {
    if (status === '긴급 구조 · 치료') {
      cls = 'bg-[#9d3a30]/90 text-white ring-1 ring-white/25 backdrop-blur-md';
      dotCls = 'bg-[#ffd2cc]';
    } else if (status === '치료 · 회복 중') {
      cls = 'bg-white/15 text-[#f6e6c8] ring-1 ring-white/25 backdrop-blur-md';
      dotCls = 'bg-[#f6d9a4]';
    } else {
      cls = 'bg-white/15 text-white ring-1 ring-white/30 backdrop-blur-md';
      dotCls = 'bg-indigo-200';
    }
  } else if (status === '긴급 구조 · 치료') {
    cls = overlay
      ? 'bg-[#8f332a]/90 text-white backdrop-blur-md ring-1 ring-white/15'
      : 'bg-[#f9ecea] text-[#8f332a] ring-1 ring-[#e8ccc8]';
    dotCls = overlay ? 'bg-[#ffd2cc]' : 'bg-[#8f332a]';
  } else if (status === '치료 · 회복 중') {
    cls = overlay
      ? 'bg-[#6d5634]/90 text-white backdrop-blur-md ring-1 ring-white/15'
      : 'bg-[#f4f1ea] text-[#6d5634] ring-1 ring-[#e2d8c5]';
    dotCls = overlay ? 'bg-[#f6e6c8]' : 'bg-[#8a6c40]';
  } else if (overlay) {
    cls = 'bg-[#2d3082]/90 text-white backdrop-blur-md ring-1 ring-white/20';
    dotCls = 'bg-indigo-200';
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold tracking-[-0.01em] whitespace-nowrap ${cls}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotCls}`} aria-hidden="true" />
      <span>{status}</span>
    </span>
  );
}
