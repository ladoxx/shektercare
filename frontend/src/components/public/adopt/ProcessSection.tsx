'use client';

import React from 'react';
import Reveal from '@/components/ui/Reveal';
import {
  CalendarHeart,
  Camera,
  Check,
  ClipboardCheck,
  FileText,
  HeartHandshake,
  Home,
  PhoneCall,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';

interface ProcessSectionProps {
  processTab: '입양' | '임시보호';
  onChangeTab: (tab: '입양' | '임시보호') => void;
  onSelectFilter: (filter: 'foster' | 'adopt') => void;
  onOpenConsult: () => void;
}

export default function ProcessSection({
  processTab,
  onChangeTab,
  onSelectFilter,
  onOpenConsult,
}: ProcessSectionProps) {
  const isAdopt = processTab === '입양';

  const phases = [
    {
      num: 'PHASE 01',
      title: '만남과 소통',
      duration: '약 2~5일',
      headerBg: 'bg-[#f4f3fb]',
      accentText: 'text-[#2d3082]',
      badgeCls: 'bg-white text-[#2d3082] border border-[#dcdaf0]',
      iconBg: 'bg-[#efedf8] text-[#2d3082]',
      steps: [
        {
          no: '01',
          icon: FileText,
          title: '신청서 접수',
          desc: isAdopt
            ? '평생 가족이 되고 싶은 아이의 입양 신청서를 작성해 주세요.'
            : '따뜻한 쉼터가 되어줄 아이의 임시보호 신청서를 작성해 주세요.',
        },
        {
          no: '02',
          icon: PhoneCall,
          title: '신청서 확인 및 전화상담',
          desc: isAdopt
            ? '담당 활동가가 생활환경, 가족 동의, 평생 돌봄 계획을 함께 이야기해요.'
            : '담당 활동가가 임보 가능 기간과 생활환경, 필요한 지원을 확인해요.',
        },
      ],
    },
    {
      num: 'PHASE 02',
      title: '안전한 확인',
      duration: '약 2~3일',
      headerBg: 'bg-[#fdf6ec]',
      accentText: 'text-[#9a5414]',
      badgeCls: 'bg-white text-[#9a5414] border border-[#f2dcc0]',
      iconBg: 'bg-[#fdf2e2] text-[#9a5414]',
      steps: [
        {
          no: '03',
          icon: Camera,
          title: '가정환경 사진 제출',
          desc: '전화상담 후 아이가 지낼 거실, 현관, 창문 안전 상태를 사진으로 확인해요.',
        },
        {
          no: '04',
          icon: ClipboardCheck,
          title: '내부 검토 및 최종 결정',
          desc: '신청서, 상담 내용, 사진을 함께 검토해 아이와 가장 잘 맞는 가정을 결정해요.',
        },
      ],
    },
    {
      num: 'PHASE 03',
      title: '가족 맞이',
      duration: '약 3~5일',
      headerBg: 'bg-[#eff6f0]',
      accentText: 'text-[#355a3e]',
      badgeCls: 'bg-white text-[#355a3e] border border-[#cfe2d3]',
      iconBg: 'bg-[#e6f2e8] text-[#355a3e]',
      steps: [
        {
          no: '05',
          icon: CalendarHeart,
          title: '인계 일정 조율',
          desc: '최종 결정 후 아이를 맞이할 날짜, 시간, 장소를 담당자와 조율해요.',
        },
        {
          no: '06',
          icon: Home,
          title: '활동가 직접 인계 · 가정방문',
          desc: '케어 활동가가 아이를 직접 데려다주며 안전한 생활환경을 확인해요.',
        },
        {
          no: '07',
          icon: HeartHandshake,
          title: isAdopt ? '입양 완료 및 근황 소통' : '임시보호 시작 및 케어 동행',
          desc: isAdopt
            ? '새로운 가족의 시작! 초기 적응과 6개월 근황 소통을 함께 이어가요.'
            : '임시보호가 시작되며 입양 홍보, 상담 및 인계 과정을 케어가 함께해요.',
        },
      ],
    },
  ];

  return (
    <>
      {/* Emotional Trust & Promise Band */}
      <section className="bg-[#2d3082] text-white py-10 sm:py-12">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 text-center space-y-5">
          <p className="text-xs font-extrabold tracking-[0.16em] text-white/70">
            CARE PROMISE
          </p>
          <h2 className="text-xl sm:text-3xl font-extrabold leading-snug max-w-2xl mx-auto">
            구조는 시작일 뿐입니다.
            <br className="hidden sm:inline" /> 한 아이가 온전한 가족을 만날 때까지 함께합니다.
          </h2>
          <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4 pt-1 text-xs sm:text-sm text-white/90">
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 border border-white/15">
              <ShieldCheck className="w-4 h-4 text-[#c8cdf8]" /> 활동가 직접 인계 · 가정방문
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 border border-white/15">
              <Stethoscope className="w-4 h-4 text-[#c8cdf8]" /> 건강검진 및 중성화 연계
            </span>
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/10 border border-white/15">
              <Sparkles className="w-4 h-4 text-[#c8cdf8]" /> 초기 적응 상담 지원
            </span>
          </div>
        </div>
      </section>

      {/* 입양 vs 임시보호 한눈에 비교 + 3-Phase Connected Journey */}
      <section id="process" className="bg-[#faf9f6] py-12 sm:py-16 scroll-mt-20">
        <div className="max-w-[1120px] mx-auto px-4 sm:px-6 space-y-12">
          {/* Side-by-side Foster vs Adopt Comparison */}
          <div>
            <p className="text-xs font-extrabold tracking-[0.15em] text-[#2d3082] mb-2">
              CHOOSE YOUR WAY
            </p>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-[#24243a] tracking-[-0.03em] mb-5">
              임시보호와 입양, 어떻게 다를까요?
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Foster Card */}
              <Reveal delay={0} className="h-full">
              <div className="h-full rounded-[22px] bg-[#fdf8f2] border border-[#f0dfc9] p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-1 hover:shadow-md transition-all duration-300">
                <div className="space-y-3">
                  <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#fff1dc] text-[#9a5414]">
                    임시보호 (Foster)
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#24243a]">
                    평생 가족을 만날 때까지 따뜻한 쉼터가 되어주세요
                  </h3>
                  <ul className="space-y-2 text-sm text-[#4c4d5e]">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#b8742a] mt-0.5 flex-shrink-0" />
                      <span>가능한 기간 동안 가정에서 아이의 사회화와 적응을 도와요</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#b8742a] mt-0.5 flex-shrink-0" />
                      <span>사료·물품 및 연계 병원 치료 지원 범위를 상담 시 안내해요</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#b8742a] mt-0.5 flex-shrink-0" />
                      <span>임시보호 중 아이와 인연이 닿으면 입양 전환도 가능해요</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectFilter('foster')}
                  className="self-start min-h-[42px] px-4 py-2 rounded-xl bg-white border border-[#e6cca8] text-[#9a5414] font-bold text-sm hover:bg-[#fff4e5] transition"
                >
                  임시보호 모집 아이들 보기 →
                </button>
              </div>
              </Reveal>

              {/* Adopt Card */}
              <Reveal delay={90} className="h-full">
              <div className="h-full rounded-[22px] bg-[#f4f3fb] border border-[#dcdaf0] p-5 sm:p-6 flex flex-col justify-between gap-4 hover:-translate-y-1 hover:shadow-md transition-all duration-300">
                <div className="space-y-3">
                  <span className="inline-block text-xs font-extrabold px-3 py-1 rounded-full bg-[#e6e4f7] text-[#2d3082]">
                    평생 입양 (Adopt)
                  </span>
                  <h3 className="text-lg sm:text-xl font-extrabold text-[#24243a]">
                    구조된 아이의 평생 가족이 되어주세요
                  </h3>
                  <ul className="space-y-2 text-sm text-[#4c4d5e]">
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#2d3082] mt-0.5 flex-shrink-0" />
                      <span>아이의 남은 생을 끝까지 책임지며 함께 일상을 나눠요</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#2d3082] mt-0.5 flex-shrink-0" />
                      <span>입양 명예회원 가입비 10만 원은 전액 구조·치료에 사용돼요</span>
                    </li>
                    <li className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#2d3082] mt-0.5 flex-shrink-0" />
                      <span>임시보호 중인 아이도 입양 신청을 통해 가족이 될 수 있어요</span>
                    </li>
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectFilter('adopt')}
                  className="self-start min-h-[42px] px-4 py-2 rounded-xl bg-[#2d3082] text-white font-bold text-sm hover:brightness-95 transition"
                >
                  입양 가능한 아이들 보기 →
                </button>
              </div>
              </Reveal>
            </div>
          </div>

          {/* 3-Phase Connected Journey */}
          <div>
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-5">
              <div>
                <p className="text-xs font-extrabold tracking-[0.15em] text-[#2d3082] mb-2">
                  HOW IT WORKS
                </p>
                <h2 className="text-2xl sm:text-4xl font-extrabold text-[#2d3082] tracking-[-0.03em]">
                  가족이 되는 과정
                </h2>
              </div>

              {/* Segmented Switcher */}
              <div className="inline-flex bg-[#efedf8] p-1 rounded-full self-start sm:self-auto">
                {(['입양', '임시보호'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => onChangeTab(t)}
                    className={`min-h-[40px] px-5 py-2 rounded-full text-sm font-bold transition ${
                      processTab === t
                        ? 'bg-[#2d3082] text-white shadow-sm'
                        : 'text-[#4c4d5e] hover:text-[#2d3082]'
                    }`}
                  >
                    {t} 절차
                  </button>
                ))}
              </div>
            </div>

            {/* Mode-Specific Summary Strip */}
            <div className="mb-6 px-4 py-3 rounded-2xl bg-white border border-[#e8e6ee] text-xs sm:text-sm text-[#4c4d5e] flex flex-wrap items-center gap-x-4 gap-y-1">
              <strong className="text-[#2d3082]">
                {isAdopt ? '입양 절차 핵심:' : '임시보호 절차 핵심:'}
              </strong>
              <span>
                {isAdopt
                  ? '평균 1~2주 소요 · 입양 명예회원 가입비 10만 원 · 입양 후 6개월 근황 공유'
                  : '평균 1주 내외 소요 · 사료 및 연계병원 지원 안내 · 임보 종료 시 신원정보 파기'}
              </span>
            </div>

            {/* Desktop Connecting Gradient Rail */}
            <div className="hidden lg:grid grid-cols-3 items-center mb-4 px-16 relative">
              <div className="col-span-3 h-0.5 bg-gradient-to-r from-[#2d3082] via-[#b8742a] to-[#42644a] rounded-full opacity-50" />
            </div>

            {/* 3 Phase Cards (Zero Orphan Cards!) */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-0 lg:gap-5">
              {phases.map((phase, pIdx) => (
                <React.Fragment key={phase.num}>
                  <Reveal delay={pIdx * 100} className="h-full">
                  <article className="h-full rounded-[22px] bg-white border border-[#e8e6ee] shadow-[0_4px_20px_rgba(45,48,130,0.04)] hover:-translate-y-1 hover:shadow-[0_12px_28px_rgba(45,48,130,0.08)] transition-all duration-300 overflow-hidden flex flex-col">
                    <div
                      className={`px-5 py-4 border-b border-[#e8e6ee]/80 flex items-center justify-between gap-2 ${phase.headerBg}`}
                    >
                      <div>
                        <p className={`text-[11px] font-extrabold tracking-[0.12em] ${phase.accentText}`}>
                          {phase.num}
                        </p>
                        <h3 className="text-lg font-extrabold text-[#24243a] mt-0.5">
                          {phase.title}
                        </h3>
                      </div>
                      <span
                        className={`text-[11px] font-bold px-2.5 py-1 rounded-full whitespace-nowrap ${phase.badgeCls}`}
                      >
                        ⏱ {phase.duration}
                      </span>
                    </div>

                    <div className="p-5 flex-1">
                      <div className="space-y-5 relative">
                        {phase.steps.map((s, sIdx) => {
                          const Icon = s.icon;
                          const isLastStep = sIdx === phase.steps.length - 1;
                          return (
                            <div key={s.no} className="relative flex items-start gap-3.5">
                              {!isLastStep && (
                                <span
                                  aria-hidden="true"
                                  className="absolute left-[18px] top-10 -bottom-5 w-0 border-l-2 border-dashed border-[#d9d7e2]"
                                />
                              )}
                              <div
                                className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 relative z-10 ${phase.iconBg}`}
                              >
                                <Icon className="w-4 h-4" />
                              </div>
                              <div className="min-w-0 pt-0.5">
                                <p className="text-sm font-extrabold text-[#24243a]">
                                  <span className={`mr-1.5 text-xs ${phase.accentText}`}>
                                    {s.no}
                                  </span>
                                  {s.title}
                                </p>
                                <p className="text-xs sm:text-sm text-[#676877] mt-1 leading-relaxed">
                                  {s.desc}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                  </Reveal>

                  {/* Mobile Vertical Connector Between Phase Cards */}
                  {pIdx < phases.length - 1 && (
                    <div className="lg:hidden flex justify-center py-1">
                      <span className="w-0.5 h-5 bg-[#d9d7e2] rounded-full" />
                    </div>
                  )}
                </React.Fragment>
              ))}
            </div>

            {/* Closing Trust & CTA Banner */}
            <div className="mt-6 rounded-[20px] bg-gradient-to-r from-[#2d3082] to-[#3f429c] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-md">
              <div className="space-y-1">
                <p className="text-base sm:text-lg font-extrabold">
                  신청서 제출만으로 바로 확정되지 않아요
                </p>
                <p className="text-xs sm:text-sm text-white/80 leading-relaxed">
                  전화상담과 가정환경 확인을 통해 아이와 가장 잘 맞는 가족을 함께 찾습니다.
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenConsult}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-white text-[#2d3082] font-extrabold text-sm hover:bg-[#faf9f6] transition whitespace-nowrap flex-shrink-0 shadow-sm"
              >
                입양·임보 상담 요청하기
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
