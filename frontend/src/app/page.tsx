'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Heart, HeartHandshake } from 'lucide-react';

const SERIF = { fontFamily: "'Noto Serif KR', Georgia, serif" };

export default function CareLandingHubPage() {
  return (
    <div className="min-h-[100dvh] bg-[#faf9f6] text-[#24243a] flex flex-col">
      {/* Slim Brand Header */}
      <header className="bg-white/95 backdrop-blur-sm border-b border-[#e8e6ee]">
        <div className="max-w-[1040px] mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-3">
          <Link href="/" className="flex items-center gap-2.5">
            <img
              src="/care-logo.png"
              alt="동물권단체 케어"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="h-5 sm:h-7 w-auto"
            />
            <span className="h-3.5 w-px bg-[#dcd9e8]" aria-hidden="true" />
            <span className="text-xs sm:text-sm font-bold text-[#2d3082]">동물권단체 케어</span>
          </Link>

          <a
            href="https://animalrights.or.kr/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#5a5b6e] hover:text-[#2d3082] transition-colors whitespace-nowrap"
          >
            <span>공식 홈페이지</span>
            <ExternalLink className="w-3 h-3 opacity-75" />
          </a>
        </div>
      </header>

      {/* Main Centered Two-Banner Hub */}
      <main className="flex-1 flex flex-col justify-center">
        <section className="max-w-[920px] w-full mx-auto px-4 sm:px-6 py-6 sm:py-12 space-y-5 sm:space-y-6">
          {/* Compact Intro */}
          <div className="text-center space-y-1.5 sm:space-y-2 pb-1">
            <h1
              style={SERIF}
              className="text-[22px] sm:text-[32px] font-bold text-[#24243a] tracking-[-0.025em] leading-[1.3] break-keep"
            >
              구조에서 가족으로, 그리고 동행까지
            </h1>
            <p className="text-xs sm:text-sm text-[#676877] break-keep">
              아이들과 함께하실 방법을 선택해 주세요.
            </p>
          </div>

          {/* Two Stacked Cinematic Banner Cards */}
          <div className="space-y-4 sm:space-y-6">
            {/* BANNER 1: 입양 · 임시보호 (/adopt) */}
            <Link
              href="/adopt"
              className="group relative block w-full rounded-[24px] sm:rounded-[28px] overflow-hidden bg-[#141c12] shadow-[0_14px_36px_rgba(18,24,16,0.16)] hover:shadow-[0_22px_50px_rgba(18,24,16,0.24)] hover:-translate-y-1 active:scale-[0.99] transition-all duration-300 ease-out min-h-[250px] sm:min-h-[270px] md:min-h-[300px]"
            >
              {/* Full-bleed Dog Photo */}
              <img
                src="/home/adopt-banner.jpg"
                alt="입양 · 임시보호 — 새로운 가족을 찾아요"
                className="absolute inset-0 w-full h-full object-cover object-[22%_center] sm:object-left group-hover:scale-[1.04] transition-transform duration-700 ease-out"
              />

              {/* Smooth Dark Gradient Scrim (Bottom on mobile, Right side on sm+) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 sm:hidden bg-gradient-to-t from-[#0d140c]/95 via-[#0f170d]/65 to-transparent"
              />
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(13,20,12,0) 0%, rgba(13,20,12,0.12) 40%, rgba(13,20,12,0.84) 60%, rgba(13,20,12,0.97) 100%)',
                }}
              />

              {/* Content Overlay */}
              <div className="relative z-10 h-full min-h-[250px] sm:min-h-[270px] md:min-h-[300px] flex items-end sm:items-center sm:justify-end p-5 sm:p-8 md:p-11">
                <div className="w-full sm:w-[48%] md:w-[44%] space-y-2 sm:space-y-3 text-white">
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#8be36b]">
                    <Heart className="w-4 h-4 stroke-[2.2]" />
                    <span>새로운 가족을 찾아요</span>
                  </div>

                  <h2 className="text-2xl sm:text-[32px] md:text-[36px] font-extrabold tracking-[-0.02em] leading-tight">
                    입양 · 임시보호
                  </h2>

                  <p className="text-xs sm:text-sm md:text-[15px] text-white/85 leading-relaxed break-keep">
                    가족을 기다리는 아이들을 만나고
                    <br className="hidden sm:inline" /> 입양·임보를 신청하세요.
                  </p>

                  <div className="pt-1 sm:pt-2 inline-flex items-center gap-2 text-sm sm:text-base font-bold text-white">
                    <span>바로가기</span>
                    <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#8be36b] group-hover:translate-x-1.5 transition-transform duration-300" />
                  </div>
                </div>
              </div>
            </Link>

            {/* BANNER 2: 대모, 대부가 되어주세요 (/sponsor) */}
            <Link
              href="/sponsor"
              className="group relative block w-full rounded-[24px] sm:rounded-[28px] overflow-hidden bg-[#0e1522] shadow-[0_14px_36px_rgba(14,21,34,0.18)] hover:shadow-[0_22px_50px_rgba(14,21,34,0.26)] hover:-translate-y-1 active:scale-[0.99] transition-all duration-300 ease-out min-h-[250px] sm:min-h-[270px] md:min-h-[300px]"
            >
              {/* Full-bleed Dog Photo */}
              <img
                src="/home/sponsor-banner.jpg"
                alt="대모, 대부가 되어주세요 — 작은 도움이 큰 변화를 만듭니다"
                className="absolute inset-0 w-full h-full object-cover object-[35%_center] sm:object-left group-hover:scale-[1.04] transition-transform duration-700 ease-out"
              />

              {/* Smooth Dark Gradient Scrim (Bottom on mobile, Right side on sm+) */}
              <div
                aria-hidden="true"
                className="absolute inset-0 sm:hidden bg-gradient-to-t from-[#0b1320]/95 via-[#0e1726]/65 to-transparent"
              />
              <div
                aria-hidden="true"
                className="hidden sm:block absolute inset-0"
                style={{
                  background:
                    'linear-gradient(90deg, rgba(11,19,32,0) 0%, rgba(11,19,32,0.12) 40%, rgba(11,19,32,0.85) 60%, rgba(11,19,32,0.98) 100%)',
                }}
              />

              {/* Content Overlay */}
              <div className="relative z-10 h-full min-h-[250px] sm:min-h-[270px] md:min-h-[300px] flex items-end sm:items-center sm:justify-end p-5 sm:p-8 md:p-11">
                <div className="w-full sm:w-[48%] md:w-[44%] space-y-2 sm:space-y-3 text-white">
                  <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#7dc4ff]">
                    <HeartHandshake className="w-4 h-4 stroke-[2.2]" />
                    <span>작은 도움이 큰 변화를 만듭니다</span>
                  </div>

                  <h2 className="text-2xl sm:text-[32px] md:text-[36px] font-extrabold tracking-[-0.02em] leading-tight">
                    대모, 대부가 되어주세요
                  </h2>

                  <p className="text-xs sm:text-sm md:text-[15px] text-white/85 leading-relaxed break-keep">
                    지금도 아이들의 곁에 따뜻한 손길이 필요합니다. 정기적인 후원으로 아이들의 행복을 지켜주세요.
                  </p>

                  <div className="pt-1 sm:pt-2 inline-flex items-center gap-2 text-sm sm:text-base font-bold text-white">
                    <span>후원하기</span>
                    <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 text-[#7dc4ff] group-hover:translate-x-1.5 transition-transform duration-300" />
                  </div>
                </div>
              </div>
            </Link>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="bg-[#121428] text-white/75 py-4 px-4 text-center text-[11px] sm:text-xs">
        <div className="max-w-[1040px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-1.5">
          <span>사단법인 동물권단체 케어 · 서울특별시 종로구 자하문로 24길 14</span>
          <Link href="/login" className="text-white/60 hover:text-white transition-colors">
            관리자 로그인
          </Link>
        </div>
      </footer>
    </div>
  );
}
