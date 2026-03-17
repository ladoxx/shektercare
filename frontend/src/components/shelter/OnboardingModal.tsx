'use client';

import React, { useState, useEffect } from 'react';
import {
  LayoutDashboard, Building2, PawPrint, HandHeart,
  Stethoscope, BarChart3, ChevronRight, ChevronLeft,
  X, CheckCircle, Sparkles,
} from 'lucide-react';

const ONBOARDING_KEY = 'onboarding_done_v1';

const steps = [
  {
    icon: Sparkles,
    color: 'bg-korean-600',
    title: '동물보호 관리 시스템에\n오신 것을 환영합니다!',
    desc: '이 시스템을 통해 보호소의 강아지, 케이지, 입양 현황을 한눈에 관리할 수 있습니다.\n잠깐의 안내를 통해 빠르게 시작해보세요.',
    image: (
      <div className="flex items-center justify-center gap-4 py-2">
        {[PawPrint, Building2, HandHeart].map((Icon, i) => (
          <div key={i} className="w-14 h-14 bg-korean-50 rounded-2xl flex items-center justify-center">
            <Icon className="w-7 h-7 text-korean-600" />
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: LayoutDashboard,
    color: 'bg-blue-600',
    title: '대시보드',
    desc: '로그인하면 가장 먼저 대시보드가 보입니다.\n총 강아지 수, 입양 대기, 병원 중인 강아지, 케이지 현황을 한눈에 확인할 수 있습니다.',
    image: (
      <div className="grid grid-cols-2 gap-3 py-2">
        {[
          { label: '전체 강아지', value: '24', color: 'bg-blue-50 text-blue-600' },
          { label: '입양 대기', value: '12', color: 'bg-green-50 text-green-600' },
          { label: '병원 중', value: '3', color: 'bg-orange-50 text-orange-600' },
          { label: '빈 케이지', value: '8', color: 'bg-gray-50 text-gray-600' },
        ].map((item, i) => (
          <div key={i} className={`${item.color} rounded-xl p-3 text-center`}>
            <p className="text-2xl font-bold">{item.value}</p>
            <p className="text-xs mt-0.5 opacity-70">{item.label}</p>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: Building2,
    color: 'bg-purple-600',
    title: '보호소 & 케이지 관리',
    desc: '보호소 → 구역 → 케이지 순서로 구성되어 있습니다.\n케이지를 클릭하면 어떤 강아지가 있는지 확인하고, 빈 케이지에 강아지를 배정할 수 있습니다.',
    image: (
      <div className="space-y-2 py-2">
        <div className="bg-gray-50 rounded-xl p-3 flex items-center gap-3">
          <Building2 className="w-5 h-5 text-purple-500 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-gray-800">서울 보호소</p>
            <p className="text-xs text-gray-500">A구역 · B구역 · C구역</p>
          </div>
        </div>
        <div className="grid grid-cols-4 gap-1.5 px-2">
          {['#1', '#2', '#3', '#4', '#5', '#6', '#7', '#8'].map((n, i) => (
            <div key={i} className={`rounded-lg p-1.5 text-center text-xs font-bold border-2 ${i < 5 ? 'border-green-400 bg-green-50 text-green-700' : 'border-gray-200 bg-white text-gray-400'}`}>
              {n}
            </div>
          ))}
        </div>
      </div>
    ),
  },
  {
    icon: PawPrint,
    color: 'bg-emerald-600',
    title: '강아지 관리',
    desc: '강아지 등록, 수정, 병원 이송, 보호소 이동 등을 관리합니다.\n강아지 카드를 클릭하면 상세 정보와 상태 변경 이력을 볼 수 있습니다.',
    image: (
      <div className="space-y-2 py-2">
        {[
          { name: '초코', breed: '믹스견', status: '보호 중', statusColor: 'bg-green-100 text-green-700' },
          { name: '망고', breed: '포메라니안', status: '입양 대기', statusColor: 'bg-blue-100 text-blue-700' },
          { name: '콩이', breed: '시바견', status: '병원 중', statusColor: 'bg-orange-100 text-orange-700' },
        ].map((dog, i) => (
          <div key={i} className="flex items-center gap-3 bg-gray-50 rounded-xl p-2.5">
            <div className="w-9 h-9 bg-emerald-100 rounded-full flex items-center justify-center">
              <PawPrint className="w-4 h-4 text-emerald-600" />
            </div>
            <div className="flex-1">
              <p className="text-sm font-semibold text-gray-800">{dog.name}</p>
              <p className="text-xs text-gray-500">{dog.breed}</p>
            </div>
            <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${dog.statusColor}`}>{dog.status}</span>
          </div>
        ))}
      </div>
    ),
  },
  {
    icon: HandHeart,
    color: 'bg-pink-600',
    title: '임시 보호 & 입양 관리',
    desc: '입양 관리 페이지에서 입양 대기 → 임시 보호 → 입양 완료 단계를 진행합니다.\n임시 보호 중 필요한 서류를 시스템에 업로드하여 관리할 수 있습니다.',
    image: (
      <div className="flex items-center gap-2 py-2">
        {[
          { label: '입양 대기', icon: PawPrint, color: 'text-gray-600 bg-gray-100' },
          { label: '임시 보호', icon: HandHeart, color: 'text-blue-600 bg-blue-100' },
          { label: '입양 완료', icon: CheckCircle, color: 'text-green-600 bg-green-100' },
        ].map((step, i) => (
          <React.Fragment key={i}>
            <div className="flex-1 flex flex-col items-center gap-1.5">
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${step.color}`}>
                <step.icon className="w-6 h-6" />
              </div>
              <p className="text-xs font-medium text-gray-700 text-center">{step.label}</p>
            </div>
            {i < 2 && <ChevronRight className="w-4 h-4 text-gray-400 flex-shrink-0 mb-4" />}
          </React.Fragment>
        ))}
      </div>
    ),
  },
  {
    icon: CheckCircle,
    color: 'bg-korean-600',
    title: '준비 완료!',
    desc: '이제 시스템을 사용할 준비가 되었습니다.\n언제든지 도움이 필요하시면 관리자에게 문의하세요.',
    image: (
      <div className="flex flex-col items-center gap-3 py-4">
        <div className="w-20 h-20 bg-korean-50 rounded-full flex items-center justify-center">
          <CheckCircle className="w-10 h-10 text-korean-600" />
        </div>
        <div className="flex gap-2">
          {[LayoutDashboard, Building2, PawPrint, Stethoscope, HandHeart, BarChart3].map((Icon, i) => (
            <div key={i} className="w-8 h-8 bg-gray-100 rounded-lg flex items-center justify-center">
              <Icon className="w-4 h-4 text-gray-500" />
            </div>
          ))}
        </div>
      </div>
    ),
  },
];

interface Props {
  userId: string;
}

export default function OnboardingModal({ userId }: Props) {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState(0);

  useEffect(() => {
    const key = `${ONBOARDING_KEY}_${userId}`;
    if (!localStorage.getItem(key)) {
      setShow(true);
    }
  }, [userId]);

  const finish = () => {
    localStorage.setItem(`${ONBOARDING_KEY}_${userId}`, '1');
    setShow(false);
  };

  if (!show) return null;

  const current = steps[step];
  const Icon = current.icon;
  const isLast = step === steps.length - 1;
  const progress = ((step + 1) / steps.length) * 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden">
        {/* Progress bar */}
        <div className="h-1 bg-gray-100">
          <div
            className="h-full bg-korean-500 transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <div className="flex gap-1">
            {steps.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  i <= step ? 'bg-korean-500' : 'bg-gray-200'
                } ${i === step ? 'w-6' : 'w-1.5'}`}
              />
            ))}
          </div>
          <button
            onClick={finish}
            className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100"
            title="건너뛰기"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="px-6 py-4">
          {/* Icon */}
          <div className={`w-12 h-12 ${current.color} rounded-2xl flex items-center justify-center mb-4 shadow-lg`}>
            <Icon className="w-6 h-6 text-white" />
          </div>

          {/* Title */}
          <h2 className="text-xl font-bold text-gray-900 mb-2 whitespace-pre-line leading-snug">
            {current.title}
          </h2>
          <p className="text-sm text-gray-500 whitespace-pre-line leading-relaxed mb-4">
            {current.desc}
          </p>

          {/* Illustration */}
          <div className="bg-gray-50 rounded-2xl px-4 py-1 mb-5">
            {current.image}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center gap-3 px-6 pb-6">
          {step > 0 && (
            <button
              onClick={() => setStep(s => s - 1)}
              className="flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              이전
            </button>
          )}
          <button
            onClick={isLast ? finish : () => setStep(s => s + 1)}
            className="flex-1 flex items-center justify-center gap-2 bg-korean-600 hover:bg-korean-700 text-white font-semibold py-2.5 px-4 rounded-xl transition-colors text-sm"
          >
            {isLast ? (
              <>
                <CheckCircle className="w-4 h-4" />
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

        {/* Skip text */}
        {!isLast && (
          <p className="text-center text-xs text-gray-400 pb-4 -mt-2">
            <button onClick={finish} className="hover:text-gray-600 underline underline-offset-2">
              안내 건너뛰기
            </button>
          </p>
        )}
      </div>
    </div>
  );
}
