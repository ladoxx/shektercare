'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  LayoutDashboard,
  Building2,
  PawPrint,
  HeartHandshake,
  Stethoscope,
  Globe,
  Smartphone,
  ShieldCheck,
  ChevronRight,
  ChevronLeft,
  X,
  CheckCircle2,
  Sparkles,
} from 'lucide-react';
import { UserRole } from '@/types';

const ONBOARDING_KEY = 'care_onboarding_done_v2';

const ROLE_LABELS: Record<string, string> = {
  [UserRole.SUPER_ADMIN]: '최고 관리자',
  [UserRole.SHELTER_ADMIN]: '보호소 관리자',
  [UserRole.SHELTER_MANAGER]: '보호소 담당자',
  [UserRole.ADOPTION_TEAM]: '입양팀',
  [UserRole.STAFF]: '케어 직원',
  [UserRole.READ_ONLY]: '읽기 전용',
};

interface OnboardingStep {
  id: string;
  badge: string;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  highlights: string[];
  visual: React.ReactNode;
}

interface Props {
  userId: string;
  userName?: string;
  userRole?: string;
  allowedHrefs?: string[];
}

export default function OnboardingModal({
  userId,
  userName,
  userRole,
  allowedHrefs = [],
}: Props) {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);

  const hasHref = (href: string) => allowedHrefs.length === 0 || allowedHrefs.includes(href);
  const canShelter = hasHref('/shelter/shelters');
  const canDogs = hasHref('/shelter/dogs');
  const canHospital = hasHref('/shelter/hospital');
  const canAdoptPortal = hasHref('/shelter/adopt-portal');
  const canSponsorPortal = hasHref('/shelter/sponsor-portal');
  const canAdmin = hasHref('/shelter/permissions') || hasHref('/shelter/system');

  const steps = useMemo<OnboardingStep[]>(() => {
    const roleLabel = (userRole && ROLE_LABELS[userRole]) || '케어 구성원';
    const welcomeCards = [
      ...(canDogs ? [{ icon: PawPrint, label: '강아지 관리', sub: '상태 · 사진' }] : []),
      ...(canHospital ? [{ icon: Stethoscope, label: '병원 · 기록', sub: '진료 · 약품' }] : []),
      ...(canAdoptPortal || canSponsorPortal ? [{ icon: HeartHandshake, label: '입양 · 결연', sub: '공개 포털' }] : []),
    ];
    const displayWelcomeCards = welcomeCards.length > 0
      ? welcomeCards
      : [{ icon: LayoutDashboard, label: '대시보드', sub: '보호소 현황' }];
    const welcomeGridCols =
      displayWelcomeCards.length === 1
        ? 'grid-cols-1'
        : displayWelcomeCards.length === 2
        ? 'grid-cols-2'
        : 'grid-cols-3';

    const list: OnboardingStep[] = [
      {
        id: 'welcome',
        badge: `${roleLabel} 계정`,
        icon: Sparkles,
        title: `${userName ? `${userName}님, ` : ''}CARE 통합 관리 시스템에\n오신 것을 환영합니다`,
        desc: '보호소 아이들의 일상 관리부터 병원 기록, 공개 입양·결연 포털까지 한곳에서 체계적으로 관리할 수 있습니다.',
        highlights: [
          '이 안내는 최초 로그인 시 한 번만 표시됩니다.',
          '부여된 권한에 맞는 메뉴만 자동으로 표시됩니다.',
        ],
        visual: (
          <div className={`grid ${welcomeGridCols} gap-2.5`}>
            {displayWelcomeCards.map((item, i) => (
              <div
                key={i}
                className="bg-white border border-slate-200/80 rounded-xl p-3 text-center shadow-sm"
              >
                <div className="w-9 h-9 mx-auto mb-2 rounded-lg bg-[#2d3082]/10 text-[#2d3082] flex items-center justify-center">
                  <item.icon className="w-4 h-4" />
                </div>
                <p className="text-xs font-bold text-slate-800">{item.label}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">{item.sub}</p>
              </div>
            ))}
          </div>
        ),
      },
    ];

    if (canShelter || canDogs) {
      list.push({
        id: 'dogs-shelters',
        badge: '보호소 · 개체 관리',
        icon: canShelter ? Building2 : PawPrint,
        title: '보호소 현황과 강아지 관리',
        desc: '대시보드에서 전체 현황을 확인하고, 강아지 카드를 눌러 사진 변경, 정보 수정, 보호소·케이지 이동을 바로 처리할 수 있습니다.',
        highlights: [
          '모바일에서 촬영한 사진도 자동으로 최적화되어 업로드됩니다.',
          ...(canShelter ? ['보호소 상세 화면에서 빠른 추가 및 일괄 등록을 지원합니다.'] : []),
          ...(canHospital ? ['병원 이송·복귀 및 진료/약품 기록이 자동 이력으로 남습니다.'] : []),
        ],
        visual: (
          <div className="space-y-2">
            {[
              { name: '단감', meta: '보호 중 · 사진·정보 수정', badge: '보호 중', cls: 'bg-emerald-50 text-emerald-700' },
              { name: '마음이', meta: '병원 치료 · 진료 기록 연동', badge: '병원 중', cls: 'bg-amber-50 text-amber-700' },
              { name: '찐빵', meta: '임시보호 · 입양 포털 연동', badge: '임보 중', cls: 'bg-indigo-50 text-[#2d3082]' },
            ].map((d, i) => (
              <div
                key={i}
                className="flex items-center justify-between gap-3 bg-white border border-slate-200/80 rounded-xl px-3.5 py-2.5"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-full bg-[#2d3082]/10 text-[#2d3082] flex items-center justify-center flex-shrink-0">
                    <PawPrint className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-800 truncate">{d.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{d.meta}</p>
                  </div>
                </div>
                <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full flex-shrink-0 ${d.cls}`}>
                  {d.badge}
                </span>
              </div>
            ))}
          </div>
        ),
      });
    }

    if (canAdoptPortal || canSponsorPortal) {
      list.push({
        id: 'portals',
        badge: '공개 포털 연동',
        icon: Globe,
        title: '입양 포털 & 대모·대부 관리',
        desc: '보호소에 등록된 아이를 클릭 한 번으로 공개 페이지에 올리고, 접수된 신청서와 결연 스토리를 실시간으로 관리합니다.',
        highlights: [
          ...(canAdoptPortal
            ? ['입양 포털 관리: 공개 프로필 등록, 5단계 심사, PDF 출력 및 인계 자동 동기화']
            : []),
          ...(canSponsorPortal
            ? ['대모·대부 관리: 구조 사연·영상 업로드, 대표 스토리 고정 및 포털 설정']
            : []),
        ],
        visual: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {canAdoptPortal && (
              <div className="bg-white border border-slate-200/80 rounded-xl p-3">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#2d3082]" />
                  <p className="text-xs font-bold text-slate-800">입양 · 임보 포털</p>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  강아지 가져오기 → 공개 게시 → 신청서 심사 · 인계 완료
                </p>
              </div>
            )}
            {canSponsorPortal && (
              <div className="bg-[#121428] border border-[#2d3082]/40 rounded-xl p-3 text-white">
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-indigo-300" />
                  <p className="text-xs font-bold">대모 · 대부 결연</p>
                </div>
                <p className="text-[11px] text-indigo-100/80 leading-relaxed">
                  구조 이야기 · 사진 · 영상 등록 및 대표 스토리 지정
                </p>
              </div>
            )}
          </div>
        ),
      });
    }

    list.push({
      id: 'mobile-profile',
      badge: '내 프로필 · 모바일 앱',
      icon: Smartphone,
      title: '모바일 앱 & 계정 설정',
      desc: '왼쪽 메뉴의 [내 프로필]에서 전용 모바일 앱(Android / iOS)을 바로 다운로드하고, 비밀번호와 내 정보를 변경할 수 있습니다.',
      highlights: [
        '전용 앱은 업데이트가 나오면 앱 안에서 바로 안내됩니다.',
        ...(canAdmin
          ? ['관리자는 [권한 관리]에서 직원별 메뉴 접근 권한을 세밀하게 설정할 수 있습니다.']
          : ['추가 메뉴 권한이 필요하면 보호소 관리자에게 요청해 주세요.']),
      ],
      visual: (
        <div className="bg-white border border-slate-200/80 rounded-xl p-3.5 flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#2d3082] text-white flex items-center justify-center flex-shrink-0">
            {canAdmin ? <ShieldCheck className="w-5 h-5" /> : <Smartphone className="w-5 h-5" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-800">
              내 프로필 → 모바일 앱 다운로드
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
              비밀번호 변경 · 최신 앱 설치 링크 확인
              {canAdmin ? ' · 권한 및 시스템 설정' : ''}
            </p>
          </div>
          <LayoutDashboard className="w-4 h-4 text-slate-300 flex-shrink-0" />
        </div>
      ),
    });

    return list;
  }, [userName, userRole, canShelter, canDogs, canHospital, canAdoptPortal, canSponsorPortal, canAdmin]);

  useEffect(() => {
    if (!userId) return;
    try {
      const key = `${ONBOARDING_KEY}_${userId}`;
      if (!localStorage.getItem(key)) {
        setStep(0);
        setShow(true);
      }
    } catch {
      // ignore storage errors in restricted browsers
    }
  }, [userId]);

  useEffect(() => {
    const onOpen = () => {
      setStep(0);
      setShow(true);
    };
    window.addEventListener('care:open-onboarding', onOpen);
    return () => window.removeEventListener('care:open-onboarding', onOpen);
  }, []);

  const finish = () => {
    try {
      localStorage.setItem(`${ONBOARDING_KEY}_${userId}`, '1');
    } catch {
      // ignore
    }
    setShow(false);
  };

  useEffect(() => {
    if (!show) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finish();
      } else if (e.key === 'ArrowRight') {
        setStep((s) => (s < steps.length - 1 ? s + 1 : s));
      } else if (e.key === 'ArrowLeft') {
        setStep((s) => (s > 0 ? s - 1 : s));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [show, steps.length]);

  if (!show) return null;

  const safeStep = Math.min(step, steps.length - 1);
  const current = steps[safeStep];
  const Icon = current.icon;
  const isLast = safeStep === steps.length - 1;
  const progress = ((safeStep + 1) / steps.length) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#121428]/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="CARE 시스템 시작 안내"
    >
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200/80">
        {/* Top Brand Header */}
        <div className="bg-gradient-to-r from-[#121428] via-[#1f235c] to-[#2d3082] px-5 pt-4 pb-5 text-white relative flex-shrink-0">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-white/15 border border-white/20 text-indigo-100">
              <Icon className="w-3.5 h-3.5" />
              {current.badge}
            </span>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-semibold text-indigo-200 tabular-nums">
                {safeStep + 1} / {steps.length}
              </span>
              <button
                type="button"
                onClick={finish}
                aria-label="안내 닫기"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/80 hover:text-white transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <h2 className="text-lg sm:text-xl font-bold whitespace-pre-line leading-snug tracking-tight">
            {current.title}
          </h2>

          {/* Smooth Progress Bar */}
          <div className="mt-4 h-1 w-full bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-white rounded-full transition-all duration-300"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="px-5 sm:px-6 py-5 overflow-y-auto space-y-4 flex-1">
          <p className="text-sm text-slate-600 leading-relaxed break-keep">
            {current.desc}
          </p>

          <div className="bg-[#faf9f6] border border-slate-200/70 rounded-2xl p-3.5">
            {current.visual}
          </div>

          <ul className="space-y-2">
            {current.highlights.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 text-xs text-slate-600 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 text-[#2d3082] flex-shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Footer Controls */}
        <div className="px-5 sm:px-6 pt-3 pb-5 border-t border-slate-100 bg-white flex-shrink-0 space-y-3">
          {/* Step Dots */}
          <div className="flex items-center justify-center gap-1.5">
            {steps.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStep(i)}
                aria-label={`${i + 1}단계로 이동`}
                className={`h-1.5 rounded-full transition-all ${
                  i === safeStep
                    ? 'w-6 bg-[#2d3082]'
                    : i < safeStep
                    ? 'w-2 bg-[#2d3082]/40'
                    : 'w-2 bg-slate-200'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2.5">
            {safeStep > 0 ? (
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
                className="min-h-[44px] flex items-center justify-center gap-1 px-4 text-sm font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200/80 rounded-xl transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                이전
              </button>
            ) : (
              <button
                type="button"
                onClick={finish}
                className="min-h-[44px] px-4 text-xs font-semibold text-slate-400 hover:text-slate-600 rounded-xl transition-colors"
              >
                건너뛰기
              </button>
            )}

            <button
              type="button"
              onClick={isLast ? finish : () => setStep((s) => Math.min(steps.length - 1, s + 1))}
              className="min-h-[44px] flex-1 flex items-center justify-center gap-1.5 bg-[#2d3082] hover:bg-[#232668] text-white font-bold px-4 rounded-xl transition-colors text-sm shadow-sm"
            >
              {isLast ? (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  시작하기
                </>
              ) : (
                <>
                  다음
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
