'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { adoptPortalApi } from '@/lib/api';
import {
  ADOPT_FORM_INTRO,
  AdoptFormConfigData,
  DEFAULT_REQUIRED_AGREE_KEYS,
  FAQ_ITEMS,
  getFormGroups,
  isQuestionVisible,
} from '@/lib/adoptConfig';
import toast from 'react-hot-toast';
import { PublicAnimal } from './AnimalDetailView';

export type PublicModalMode =
  | null
  | '입양'
  | '임시보호'
  | '상담'
  | 'help'
  | 'privacy'
  | 'terms'
  | 'email-refusal';

interface ApplicationModalProps {
  mode: PublicModalMode;
  activeAnimal: PublicAnimal | null;
  onClose: () => void;
  onSwitchMode: (mode: PublicModalMode) => void;
}

const REQUIRED_AGREE_KEYS = DEFAULT_REQUIRED_AGREE_KEYS;

export default function ApplicationModal({
  mode,
  activeAnimal,
  onClose,
  onSwitchMode,
}: ApplicationModalProps) {
  const titleId = useId();
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const [stepIdx, setStepIdx] = useState(0);
  const [formValues, setFormValues] = useState<Record<string, any>>({});
  const [hasSavedDraft, setHasSavedDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [viewportStyle, setViewportStyle] = useState<{ height: string; top: string } | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [remoteFormConfigs, setRemoteFormConfigs] = useState<{
    adopt: AdoptFormConfigData | null;
    foster: AdoptFormConfigData | null;
  }>({ adopt: null, foster: null });

  // Consult state
  const [consultName, setConsultName] = useState('');
  const [consultPhone, setConsultPhone] = useState('');
  const [consultTime, setConsultTime] = useState('오후');
  const [consultReason, setConsultReason] = useState('');

  const isMultiStep = mode === '입양' || mode === '임시보호';
  const draftKey = isMultiStep
    ? `care_adopt_draft_${mode}_${activeAnimal?.id || 'general'}`
    : '';

  // Fetch live form questions whenever an application modal opens
  useEffect(() => {
    if (!isMultiStep) return;
    let cancelled = false;
    adoptPortalApi
      .getPublicFormConfig()
      .then((data) => {
        if (cancelled) return;
        setRemoteFormConfigs({
          adopt: data?.adopt || null,
          foster: data?.foster || null,
        });
      })
      .catch(() => {
        // Fallback silently to built-in adoptConfig defaults
      });
    return () => {
      cancelled = true;
    };
  }, [isMultiStep, mode]);

  const activeRemoteConfig =
    mode === '입양'
      ? remoteFormConfigs.adopt
      : mode === '임시보호'
      ? remoteFormConfigs.foster
      : null;

  const formGroups = useMemo(() => {
    if (mode === '입양' || mode === '임시보호') {
      if (
        activeRemoteConfig &&
        Array.isArray(activeRemoteConfig.groups) &&
        activeRemoteConfig.groups.length > 0
      ) {
        return activeRemoteConfig.groups;
      }
      return getFormGroups(mode);
    }
    return [];
  }, [mode, activeRemoteConfig]);

  const resolvedFormIntro =
    activeRemoteConfig && typeof activeRemoteConfig.intro === 'string'
      ? activeRemoteConfig.intro
      : mode === '입양'
      ? ADOPT_FORM_INTRO
      : '';

  const buildInitialValues = (): Record<string, any> => {
    if (mode === '임시보호' && activeAnimal?.name) {
      return { animalName: activeAnimal.name };
    }
    if (mode === '입양' && activeAnimal) {
      const mappedSpecies =
        activeAnimal.species === '강아지'
          ? '개'
          : activeAnimal.species === '고양이'
          ? '고양이'
          : '';
      const mappedMember =
        activeAnimal.species === '강아지'
          ? ['강아지 입양명예회원']
          : activeAnimal.species === '고양이'
          ? ['고양이 입양명예회원']
          : [];
      return {
        animalName: activeAnimal.name,
        ...(mappedSpecies ? { species: mappedSpecies } : {}),
        ...(mappedMember.length ? { memberType: mappedMember } : {}),
      };
    }
    return {};
  };

  // Initialize & restore draft on open; clear stale values on close so PII never leaks across draftKeys
  useEffect(() => {
    if (!mode) {
      setFormValues({});
      setHasSavedDraft(false);
      return;
    }
    setStepIdx(0);
    setSubmittedId(null);
    setHasSavedDraft(false);

    if (mode === '상담') {
      setConsultName('');
      setConsultPhone('');
      setConsultTime('오후');
      setConsultReason('');
      return;
    }

    if (isMultiStep && draftKey && typeof window !== 'undefined') {
      try {
        // Clear any legacy localStorage draft so PII never lingers across browser sessions
        localStorage.removeItem(draftKey);
        const saved = sessionStorage.getItem(draftKey);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0) {
            setFormValues({ ...buildInitialValues(), ...parsed });
            setHasSavedDraft(true);
            return;
          }
        }
      } catch {
        // Ignore corrupted draft
      }
      setFormValues(buildInitialValues());
    }
  }, [mode, activeAnimal?.id]);

  // Auto-save draft to sessionStorage only when user actually typed beyond initial defaults
  useEffect(() => {
    if (!isMultiStep || !draftKey || submittedId || typeof window === 'undefined') return;
    if (Object.keys(formValues).length === 0) return;
    const initial = buildInitialValues();
    const hasChanges = Object.entries(formValues).some(([k, v]) => {
      if (initial[k] !== undefined && JSON.stringify(initial[k]) === JSON.stringify(v)) return false;
      if (Array.isArray(v)) return v.length > 0;
      return Boolean(String(v || '').trim());
    });
    if (!hasChanges) return;
    try {
      sessionStorage.setItem(draftKey, JSON.stringify(formValues));
    } catch {
      // Ignore storage quota errors
    }
  }, [formValues, isMultiStep, draftKey, submittedId]);

  // Body scroll lock + ESC handler (stable ref so it doesn't re-bind on every keystroke)
  const closeHandlerRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!mode) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeHandlerRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [mode]);

  // Scroll modal body to top on step change & clamp stepIdx if remote config has fewer steps
  useEffect(() => {
    if (formGroups.length > 0 && stepIdx >= formGroups.length) {
      setStepIdx(formGroups.length - 1);
    }
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  }, [stepIdx, mode, formGroups.length]);

  // Track mobile visualViewport so the modal shrinks cleanly above the virtual keyboard
  // (Must be declared BEFORE early `if (!mode) return null;` to obey React Rules of Hooks)
  useEffect(() => {
    if (!mode || typeof window === 'undefined' || !window.visualViewport) return;
    const vv = window.visualViewport;
    const updateViewport = () => {
      const isMobile = window.innerWidth < 640;
      if (!isMobile) {
        setViewportStyle(null);
        setKeyboardOpen(false);
        return;
      }
      const heightRatio = vv.height / window.innerHeight;
      setKeyboardOpen(heightRatio < 0.78);
      setViewportStyle({
        height: `${Math.round(vv.height)}px`,
        top: `${Math.round(vv.offsetTop)}px`,
      });
    };
    updateViewport();
    vv.addEventListener('resize', updateViewport);
    vv.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    return () => {
      vv.removeEventListener('resize', updateViewport);
      vv.removeEventListener('scroll', updateViewport);
      window.removeEventListener('resize', updateViewport);
    };
  }, [mode]);

  if (!mode) return null;

  const hasTypedProgress = () => {
    if (submittedId) return false;
    if (mode === '상담') {
      return Boolean(consultName.trim() || consultPhone.trim() || consultReason.trim());
    }
    if (!isMultiStep) return false;
    const initial = buildInitialValues();
    return Object.entries(formValues).some(([k, v]) => {
      if (initial[k] !== undefined && JSON.stringify(initial[k]) === JSON.stringify(v)) return false;
      if (Array.isArray(v)) return v.length > 0;
      return Boolean(String(v || '').trim());
    });
  };

  const handleRequestClose = () => {
    if (hasTypedProgress()) {
      const msg = isMultiStep
        ? '작성 중인 내용이 임시 저장되었습니다. 창을 닫으시겠어요?'
        : '작성 중인 내용이 있습니다. 창을 닫으시겠어요?';
      if (!confirm(msg)) return;
    }
    onClose();
  };
  closeHandlerRef.current = handleRequestClose;

  const handleResetDraft = () => {
    if (draftKey && typeof window !== 'undefined') {
      sessionStorage.removeItem(draftKey);
      localStorage.removeItem(draftKey);
    }
    setFormValues(buildInitialValues());
    setStepIdx(0);
    setHasSavedDraft(false);
    toast.success('작성 내용을 초기화했습니다.');
  };

  const handleConsultSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consultName.trim() || !consultPhone.trim() || !consultReason.trim()) {
      toast.error('필수 항목을 모두 입력해 주세요.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await adoptPortalApi.submitApplication({
        animalId: activeAnimal?.id || null,
        type: '상담',
        person: consultName.trim(),
        phone: consultPhone.trim(),
        time: consultTime,
        reason: consultReason.trim(),
        answers: [
          { label: '대상 동물', value: activeAnimal?.name || '선택하지 않음' },
          { label: '신청자 이름', value: consultName.trim() },
          { label: '연락처', value: consultPhone.trim() },
          { label: '연락 가능 시간', value: consultTime },
          { label: '궁금한 내용', value: consultReason.trim() },
        ],
        values: {
          person: consultName.trim(),
          phone: consultPhone.trim(),
          time: consultTime,
          reason: consultReason.trim(),
        },
      });
      setSubmittedId(res.application?.id?.slice(0, 8) || '완료');
      toast.success('상담 요청이 접수되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '접수에 실패했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleMultiStepSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isMultiStep) return;

    const currentQuestions = (formGroups[stepIdx]?.questions || []).filter((q) =>
      isQuestionVisible(q.key, formValues)
    );

    for (const q of currentQuestions) {
      if (q.kind === 'checkboxes' && q.req) {
        const selected = Array.isArray(formValues[q.key]) ? formValues[q.key] : [];
        if (selected.length === 0) {
          toast.error(`"${q.label}" 항목을 하나 이상 선택해 주세요.`);
          return;
        }
      } else if (q.kind === 'radio' && q.allowOther && formValues[q.key] === '기타') {
        const otherText = String(formValues[`${q.key}__other`] || '').trim();
        if (!otherText) {
          toast.error('기타 내용을 입력해 주세요.');
          return;
        }
      } else if (
        q.req &&
        ['text', 'tel', 'email', 'area'].includes(q.kind) &&
        !String(formValues[q.key] || '').trim()
      ) {
        toast.error(`"${q.label}" 항목을 입력해 주세요.`);
        return;
      }

      const mustAgree =
        typeof q.requireAgree === 'boolean'
          ? q.requireAgree
          : REQUIRED_AGREE_KEYS.has(q.key);
      if (
        mustAgree &&
        typeof formValues[q.key] === 'string' &&
        formValues[q.key].startsWith('아니')
      ) {
        toast.error('필수 동의 항목에 동의하셔야 신청을 진행할 수 있습니다.');
        return;
      }
    }

    if (stepIdx < formGroups.length - 1) {
      setStepIdx((s) => s + 1);
      return;
    }

    const answers = formGroups
      .flatMap((g) => g.questions)
      .filter((q) => isQuestionVisible(q.key, formValues))
      .map((q) => {
        const raw = formValues[q.key];
        let value = '';
        if (q.kind === 'check') {
          value = raw === true ? '확인' : '';
        } else if (q.kind === 'checkboxes') {
          value = Array.isArray(raw) ? raw.join(', ') : '';
        } else if (q.kind === 'radio' && q.allowOther && raw === '기타') {
          const otherText = String(formValues[`${q.key}__other`] || '').trim();
          value = otherText ? `기타: ${otherText}` : '기타';
        } else {
          value = String(raw || '').trim();
        }
        return { label: q.label, value };
      });

    setSubmitting(true);
    try {
      const res = await adoptPortalApi.submitApplication({
        animalId: activeAnimal?.id || null,
        type: mode,
        person: String(formValues.person || '').trim(),
        phone: String(formValues.phone || '').trim(),
        time: String(formValues.time || '').trim(),
        duration: String(formValues.duration || '').trim(),
        reason: String(formValues.reason || '').trim(),
        answers,
        values: formValues,
      });
      if (draftKey && typeof window !== 'undefined') {
        sessionStorage.removeItem(draftKey);
        localStorage.removeItem(draftKey);
      }
      setSubmittedId(res.application?.id?.slice(0, 8) || '완료');
      toast.success('신청서가 접수되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '신청 접수 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFieldFocusCapture = (e: React.FocusEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    const tag = target.tagName;
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return;
    if (tag === 'INPUT' && ['radio', 'checkbox', 'button', 'submit'].includes((target as HTMLInputElement).type)) {
      return;
    }
    // Wait for virtual keyboard animation to settle, then scroll the field into view
    const scrollTarget = () => {
      try {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } catch {
        target.scrollIntoView(false);
      }
    };
    setTimeout(scrollTarget, 160);
    setTimeout(scrollTarget, 360);
  };

  const modalTitle =
    mode === 'help'
      ? 'CARE 상담 안내'
      : mode === 'privacy'
      ? '개인정보처리방침'
      : mode === 'terms'
      ? '서비스 이용약관'
      : mode === 'email-refusal'
      ? '이메일무단수집거부'
      : mode === '상담'
      ? '상담 요청'
      : `${mode} 신청서`;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={handleRequestClose}
      style={viewportStyle ? { height: viewportStyle.height, top: viewportStyle.top, bottom: 'auto' } : undefined}
      className="fixed inset-x-0 top-0 bottom-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 bg-[#1b1b35]/60 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`bg-white w-full sm:max-w-[580px] flex flex-col shadow-2xl overflow-hidden ${
          isMultiStep
            ? 'h-full rounded-none sm:h-auto sm:max-h-[90dvh] sm:rounded-[18px]'
            : 'max-h-[92%] sm:max-h-[90dvh] rounded-t-2xl sm:rounded-[18px]'
        }`}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-[#e8e6ee] flex-shrink-0">
          <div>
            <h2 id={titleId} className="text-lg sm:text-xl font-extrabold text-[#2d3082]">
              {modalTitle}
            </h2>
            {isMultiStep && !submittedId && (
              <p className="text-xs text-[#676877] mt-0.5">
                대상: {activeAnimal?.name || '동물 추천 희망'} · 자동 임시저장 중
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={handleRequestClose}
            aria-label="닫기"
            className="w-10 h-10 rounded-full bg-[#efedf8] text-[#2d3082] text-xl flex items-center justify-center hover:brightness-95 flex-shrink-0"
          >
            ×
          </button>
        </div>

        {/* Sticky Progress Header for Multi-step Forms */}
        {isMultiStep && !submittedId && (
          <div className="px-5 sm:px-6 py-3 bg-[#faf9f6] border-b border-[#e8e6ee] space-y-2 flex-shrink-0">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#2d3082]">
                {stepIdx + 1} / {formGroups.length} 단계 · {formGroups[stepIdx]?.title}
              </span>
              <span className="text-[#676877]">약 {mode === '입양' ? '5~7분' : '3~5분'} 소요</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#efedf8] overflow-hidden">
              <div
                className="h-full bg-[#2d3082] transition-all duration-300"
                style={{ width: `${((stepIdx + 1) / formGroups.length) * 100}%` }}
              />
            </div>
            {!keyboardOpen && (
              <div className="flex gap-1 overflow-x-auto pb-0.5">
                {formGroups.map((g, i) => (
                  <button
                    key={g.title}
                    type="button"
                    disabled={i > stepIdx}
                    onClick={() => i <= stepIdx && setStepIdx(i)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition ${
                      i === stepIdx
                        ? 'bg-[#2d3082] text-white'
                        : i < stepIdx
                        ? 'bg-[#efedf8] text-[#2d3082] hover:brightness-95'
                        : 'bg-white text-gray-400 border border-gray-200 cursor-not-allowed'
                    }`}
                  >
                    {i + 1}. {g.title}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Modal Body */}
        <div
          ref={scrollRef}
          onFocusCapture={handleFieldFocusCapture}
          style={{ scrollPaddingBottom: '140px' }}
          className="p-5 sm:p-6 pb-28 sm:pb-6 overflow-y-auto flex-1 overscroll-contain"
        >
          {mode === 'privacy' ? (
            <div className="space-y-4 text-xs sm:text-sm text-[#3b3c4d] leading-relaxed">
              <p>
                사단법인 동물권단체 케어(이하 &apos;케어&apos;)는 「개인정보 보호법」 제30조에 따라
                정보주체의 개인정보를 보호하고 이와 관련한 고충을 신속하고 원활하게 처리할 수 있도록
                다음과 같이 개인정보처리방침을 수립·공개합니다.
              </p>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제1조 (개인정보의 처리 목적)</h3>
                <p>
                  케어는 입양 및 임시보호 신청 접수·심사, 신청자 본인 확인, 전화·문자 상담 및 안내,
                  가정방문 및 동물 인계, 입양·임시보호 사후 근황 확인과 민원 처리를 목적으로
                  최소한의 개인정보를 처리합니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제2조 (처리하는 개인정보의 항목)</h3>
                <ul className="list-disc pl-5 space-y-1 text-[#4c4d5e]">
                  <li>필수 항목: 성명, 연락처, 생년월일(또는 나이), 실거주지 주소, 직업, 가족 구성 및 주거·반려동물 양육 환경 정보</li>
                  <li>선택 항목: 이메일, SNS(인스타그램·페이스북) 계정, 다니는 동물병원 정보, 상담 요청 사유</li>
                  <li>인계 시 확인 항목: 신분증 사본(주민등록번호 뒷자리 등 민감정보 마스킹 처리 후 본인 확인 목적)</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제3조 (개인정보의 처리 및 보유 기간)</h3>
                <ul className="list-disc pl-5 space-y-1 text-[#4c4d5e]">
                  <li>입양 완료 시: 동물보호 및 사후 관리 목적 달성 시까지 또는 관련 법령에 따른 보존 기간까지 보유</li>
                  <li>임시보호 종료·신청 취소·미선정 시: 목적 달성 후 지체 없이 파기 (신분증 확인 정보는 확인 완료 즉시 파기)</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제4조 (개인정보의 제3자 제공 및 안전성 확보)</h3>
                <p>
                  케어는 정보주체의 동의 또는 법령의 특별한 규정이 있는 경우를 제외하고 개인정보를
                  제3자에게 제공하지 않습니다. 또한 접근 권한 통제, 암호화 통신(HTTPS) 적용,
                  보유 기간 만료 시 복구 불가능한 방식의 파기 등 안전성 확보 조치를 이행합니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제5조 (정보주체의 권리·의무 및 행사방법)</h3>
                <p>
                  정보주체는 언제든지 본인의 개인정보에 대한 열람, 정정·삭제, 처리정지를 요구할 수
                  있으며, 케어는 지체 없이 필요한 조치를 취합니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제6조 (개인정보 보호 문의처)</h3>
                <p>
                  사단법인 동물권단체 케어 입양·임시보호 담당팀 · 공식 홈페이지{' '}
                  <a
                    href="https://animalrights.or.kr/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#2d3082] underline underline-offset-2 font-semibold"
                  >
                    animalrights.or.kr
                  </a>{' '}
                  또는 본 포털의 상담 요청 메뉴를 통해 문의하실 수 있습니다.
                </p>
              </div>

              <p className="text-[11px] text-[#676877] pt-2 border-t border-[#e8e6ee]">
                공고 및 시행일자: 2026년 1월 1일
              </p>
            </div>
          ) : mode === 'terms' ? (
            <div className="space-y-4 text-xs sm:text-sm text-[#3b3c4d] leading-relaxed">
              <p>
                본 약관은 사단법인 동물권단체 케어(이하 &apos;케어&apos;)가 운영하는 입양·임시보호
                전용 포털(CARE ADOPT, 이하 &apos;포털&apos;)의 이용과 관련하여 케어와 이용자 간의
                권리·의무 및 책임사항을 규정함을 목적으로 합니다.
              </p>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제1조 (서비스의 성격 및 내용)</h3>
                <p>
                  본 포털은 케어의 공식 홈페이지(animalrights.or.kr)와 별도로 운영되는 구조 동물
                  입양·임시보호 전용 안내 및 신청 접수 창구입니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제2조 (이용자의 의무)</h3>
                <ul className="list-disc pl-5 space-y-1 text-[#4c4d5e]">
                  <li>신청서 작성 시 사실에 근거한 정확한 정보를 기재하여야 하며, 허위 기재 또는 타인 명의 도용을 금지합니다.</li>
                  <li>입양 및 임시보호 진행 시 「동물보호법」 및 케어의 입양·임시보호 서약 사항을 준수하여야 합니다.</li>
                </ul>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제3조 (신청 심사 및 선정)</h3>
                <p>
                  온라인 신청서 제출만으로 입양 또는 임시보호가 확정되지 않으며, 동물의 특성과
                  가정 환경에 대한 내부 심사 및 상담 결과에 따라 선정 여부가 결정됩니다. 허위 사실이
                  확인될 경우 선정이 취소될 수 있습니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제4조 (지식재산권 및 게시물 이용 제한)</h3>
                <p>
                  포털에 게시된 구조 동물의 사진·영상·프로필 및 모든 콘텐츠의 저작권은 케어에
                  귀속되며, 사전 서면 동의 없는 무단 복제·배포·상업적 이용을 금합니다.
                </p>
              </div>

              <div className="space-y-1.5">
                <h3 className="font-bold text-[#2d3082]">제5조 (면책 및 준거법)</h3>
                <p>
                  케어는 천재지변, 통신 장애 등 불가항력적 사유로 인한 서비스 중단에 대해 책임을 지지
                  않으며, 본 약관과 관련된 분쟁은 대한민국 법령에 따릅니다.
                </p>
              </div>
            </div>
          ) : mode === 'email-refusal' ? (
            <div className="space-y-4 text-xs sm:text-sm text-[#3b3c4d] leading-relaxed">
              <div className="p-4 rounded-xl bg-[#faf9f6] border border-[#e8e6ee] space-y-2">
                <p className="font-bold text-[#2d3082]">
                  이메일 주소 무단수집 거부 안내
                </p>
                <p>
                  본 웹사이트에 게시된 이메일 주소가 전자우편 수집 프로그램이나 그 밖의 기술적
                  장치를 이용하여 무단으로 수집되는 것을 거부하며, 이를 위반 시 「정보통신망
                  이용촉진 및 정보보호 등에 관한 법률」에 의해 형사 처벌됨을 유념하시기 바랍니다.
                </p>
              </div>
              <div className="space-y-1.5 text-xs text-[#5a5b6e]">
                <p className="font-bold text-[#24243a]">
                  관련 법령: 정보통신망 이용촉진 및 정보보호 등에 관한 법률 제50조의2
                </p>
                <ul className="list-disc pl-5 space-y-1">
                  <li>누구든지 인터넷 홈페이지 운영자 또는 관리자의 사전 동의 없이 인터넷 홈페이지에서 자동으로 전자우편주소를 수집하는 프로그램이나 그 밖의 기술적 장치를 이용하여 전자우편주소를 수집하여서는 아니 됩니다.</li>
                  <li>누구든지 제1항을 위반하여 수집된 전자우편주소를 판매·유통하여서는 아니 됩니다.</li>
                  <li>누구든지 제1항 및 제2항에 따라 수집·판매 및 유통이 금지된 전자우편주소임을 알면서 이를 정보 전송에 이용하여서는 아니 됩니다.</li>
                </ul>
              </div>
            </div>
          ) : mode === 'help' ? (
            <div className="space-y-4">
              <div className="divide-y divide-[#e8e6ee]">
                {FAQ_ITEMS.map((item, i) => (
                  <details key={i} className="py-3" open={i === 0}>
                    <summary className="font-bold text-sm cursor-pointer">{item.q}</summary>
                    <p className="text-xs sm:text-sm text-[#676877] mt-1.5 leading-relaxed">
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
              <button
                type="button"
                onClick={() => onSwitchMode('상담')}
                className="w-full min-h-[46px] rounded-[10px] bg-[#2d3082] text-white font-bold text-sm"
              >
                담당자 상담 요청하기
              </button>
            </div>
          ) : submittedId ? (
            <div className="space-y-4 py-4">
              <h3 className="text-xl font-bold text-[#2d3082]">접수가 완료되었습니다.</h3>
              <div className="flex items-center gap-2 text-sm bg-[#faf9f6] p-3.5 rounded-xl border border-[#e8e6ee]">
                <span>
                  접수번호: <strong className="font-mono text-[#2d3082]">{submittedId}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard
                      ?.writeText(submittedId)
                      .then(() => toast.success('접수번호 복사됨'))
                      .catch(() => {});
                  }}
                  className="ml-auto text-xs px-2.5 py-1 rounded-lg bg-[#efedf8] text-[#2d3082] font-bold"
                >
                  복사
                </button>
              </div>
              <p className="text-sm text-[#676877] leading-relaxed">
                담당자가 신청 내용을 확인한 뒤 영업일 기준 2~5일 이내에 남겨주신 연락처로
                전화상담을 진행합니다.
              </p>
              <button
                type="button"
                onClick={onClose}
                className="w-full min-h-[46px] rounded-[10px] bg-[#2d3082] text-white font-bold text-sm"
              >
                닫기
              </button>
            </div>
          ) : mode === '상담' ? (
            <form id="consult-form" onSubmit={handleConsultSubmit} className="space-y-4">
              <div>
                <label htmlFor="consult-animal" className="block text-sm font-bold mb-1">
                  대상 동물
                </label>
                <input
                  id="consult-animal"
                  value={activeAnimal?.name || '선택하지 않음 (일반 상담)'}
                  readOnly
                  className="w-full p-2.5 border border-[#d9d7e2] rounded-lg bg-[#faf9f6] text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="consult-name" className="block text-sm font-bold mb-1">
                  신청자 이름 *
                </label>
                <input
                  id="consult-name"
                  required
                  value={consultName}
                  onChange={(e) => setConsultName(e.target.value)}
                  placeholder="성함을 입력해 주세요"
                  className="w-full p-2.5 border border-[#d9d7e2] rounded-lg text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="consult-phone" className="block text-sm font-bold mb-1">
                  연락처 *
                </label>
                <input
                  id="consult-phone"
                  required
                  type="tel"
                  value={consultPhone}
                  onChange={(e) => setConsultPhone(e.target.value)}
                  placeholder="010-0000-0000"
                  className="w-full p-2.5 border border-[#d9d7e2] rounded-lg text-base sm:text-sm"
                />
              </div>
              <div>
                <label htmlFor="consult-time" className="block text-sm font-bold mb-1">
                  연락 가능 시간
                </label>
                <select
                  id="consult-time"
                  value={consultTime}
                  onChange={(e) => setConsultTime(e.target.value)}
                  className="w-full p-2.5 border border-[#d9d7e2] rounded-lg bg-white text-base sm:text-sm"
                >
                  <option>오전</option>
                  <option>오후</option>
                  <option>저녁</option>
                  <option>언제든 가능</option>
                </select>
              </div>
              <div>
                <label htmlFor="consult-reason" className="block text-sm font-bold mb-1">
                  궁금한 내용 *
                </label>
                <textarea
                  id="consult-reason"
                  required
                  rows={3}
                  value={consultReason}
                  onChange={(e) => setConsultReason(e.target.value)}
                  placeholder="궁금한 내용을 자유롭게 작성해 주세요."
                  className="w-full p-2.5 border border-[#d9d7e2] rounded-lg text-base sm:text-sm"
                />
              </div>
            </form>
          ) : (
            <form id="multistep-form" onSubmit={handleMultiStepSubmit} className="space-y-4">
              {hasSavedDraft && (
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-[#efedf8] text-xs text-[#2d3082]">
                  <span className="font-semibold">임시 저장된 작성 내용을 불러왔어요.</span>
                  <button
                    type="button"
                    onClick={handleResetDraft}
                    className="underline font-bold flex-shrink-0"
                  >
                    처음부터 작성
                  </button>
                </div>
              )}

              {stepIdx === 0 && (
                resolvedFormIntro.trim() ? (
                  <div className="bg-[#faf9f6] border border-[#e8e6ee] rounded-xl p-3.5 text-xs text-[#4b4c5e] whitespace-pre-line leading-relaxed">
                    {resolvedFormIntro}
                  </div>
                ) : mode === '임시보호' ? (
                  <p className="text-xs text-[#676877] bg-[#faf9f6] border border-[#e8e6ee] rounded-xl p-3">
                    가정환경 사진은 전화상담 후 제출합니다. 최종 결정 후 케어 활동가가 직접
                    인계하며 가정방문을 합니다.
                  </p>
                ) : null
              )}

              <div className="space-y-4">
                {formGroups[stepIdx]?.questions
                  .filter((q) => isQuestionVisible(q.key, formValues))
                  .map((q) => {
                    const fieldId = `adopt-q-${q.key}`;
                    return (
                      <div key={q.key}>
                        {q.kind === 'check' ? (
                          <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                            <input
                              id={fieldId}
                              type="checkbox"
                              required={q.req}
                              checked={Boolean(formValues[q.key])}
                              onChange={(e) =>
                                setFormValues((prev) => ({ ...prev, [q.key]: e.target.checked }))
                              }
                              className="w-5 h-5 mt-0.5 flex-shrink-0 accent-[#2d3082]"
                            />
                            <span>{q.label}</span>
                          </label>
                        ) : (
                          <>
                            <label htmlFor={fieldId} className="block text-sm font-bold mb-1.5 leading-snug">
                              {q.label} {q.req ? <span className="text-[#a33c32]">*</span> : ''}
                            </label>
                            {q.kind === 'select' ? (
                              <select
                                id={fieldId}
                                required={q.req}
                                value={formValues[q.key] || ''}
                                onChange={(e) =>
                                  setFormValues((prev) => ({ ...prev, [q.key]: e.target.value }))
                                }
                                className="w-full p-2.5 border border-[#d9d7e2] rounded-xl bg-white text-base sm:text-sm"
                              >
                                <option value="">선택해 주세요</option>
                                {(q.opts || []).map((opt) => (
                                  <option key={opt} value={opt}>
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            ) : q.kind === 'checkboxes' ? (
                              <div className="space-y-2">
                                {(q.opts || []).map((opt) => {
                                  const currentList: string[] = Array.isArray(formValues[q.key])
                                    ? formValues[q.key]
                                    : [];
                                  const isChecked = currentList.includes(opt);
                                  return (
                                    <label
                                      key={opt}
                                      className={`flex items-start gap-2.5 p-3 border rounded-xl cursor-pointer text-sm transition ${
                                        isChecked
                                          ? 'border-[#2d3082] bg-[#efedf8]/50'
                                          : 'border-[#d9d7e2] bg-white hover:bg-[#faf9f6]'
                                      }`}
                                    >
                                      <input
                                        type="checkbox"
                                        checked={isChecked}
                                        onChange={(e) => {
                                          setFormValues((prev) => {
                                            const prevList: string[] = Array.isArray(prev[q.key])
                                              ? prev[q.key]
                                              : [];
                                            const nextList = e.target.checked
                                              ? [...prevList, opt]
                                              : prevList.filter((item) => item !== opt);
                                            return { ...prev, [q.key]: nextList };
                                          });
                                        }}
                                        className="w-4 h-4 mt-0.5 flex-shrink-0 accent-[#2d3082]"
                                      />
                                      <span className="leading-snug">{opt}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            ) : q.kind === 'radio' ? (
                              <div className="space-y-2">
                                {(q.opts || []).map((opt) => (
                                  <label
                                    key={opt}
                                    className={`flex items-start gap-2.5 p-3 border rounded-xl cursor-pointer text-sm transition ${
                                      formValues[q.key] === opt
                                        ? 'border-[#2d3082] bg-[#efedf8]/50'
                                        : 'border-[#d9d7e2] bg-white hover:bg-[#faf9f6]'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name={q.key}
                                      required={q.req}
                                      value={opt}
                                      checked={formValues[q.key] === opt}
                                      onChange={(e) =>
                                        setFormValues((prev) => ({
                                          ...prev,
                                          [q.key]: e.target.value,
                                        }))
                                      }
                                      className="w-4 h-4 mt-0.5 flex-shrink-0 accent-[#2d3082]"
                                    />
                                    <span className="leading-snug">{opt}</span>
                                  </label>
                                ))}
                                {q.allowOther && (
                                  <div
                                    className={`p-3 border rounded-xl text-sm transition ${
                                      formValues[q.key] === '기타'
                                        ? 'border-[#2d3082] bg-[#efedf8]/50'
                                        : 'border-[#d9d7e2] bg-white hover:bg-[#faf9f6]'
                                    }`}
                                  >
                                    <label className="flex items-center gap-2.5 cursor-pointer">
                                      <input
                                        type="radio"
                                        name={q.key}
                                        required={q.req}
                                        value="기타"
                                        checked={formValues[q.key] === '기타'}
                                        onChange={() =>
                                          setFormValues((prev) => ({ ...prev, [q.key]: '기타' }))
                                        }
                                        className="w-4 h-4 flex-shrink-0 accent-[#2d3082]"
                                      />
                                      <span>기타:</span>
                                      <input
                                        type="text"
                                        value={formValues[`${q.key}__other`] || ''}
                                        onFocus={() =>
                                          setFormValues((prev) => ({ ...prev, [q.key]: '기타' }))
                                        }
                                        onChange={(e) =>
                                          setFormValues((prev) => ({
                                            ...prev,
                                            [q.key]: '기타',
                                            [`${q.key}__other`]: e.target.value,
                                          }))
                                        }
                                        placeholder="직접 입력해 주세요"
                                        className="flex-1 px-2 py-1 border-b border-[#d9d7e2] bg-transparent text-base sm:text-sm focus:outline-none focus:border-[#2d3082]"
                                      />
                                    </label>
                                  </div>
                                )}
                              </div>
                            ) : q.kind === 'area' ? (
                              <textarea
                                id={fieldId}
                                required={q.req}
                                rows={3}
                                placeholder={q.placeholder}
                                value={formValues[q.key] || ''}
                                onChange={(e) =>
                                  setFormValues((prev) => ({ ...prev, [q.key]: e.target.value }))
                                }
                                className="w-full p-2.5 border border-[#d9d7e2] rounded-xl text-base sm:text-sm"
                              />
                            ) : (
                              <input
                                id={fieldId}
                                type={q.kind}
                                required={q.req}
                                placeholder={q.placeholder}
                                value={formValues[q.key] || ''}
                                onChange={(e) =>
                                  setFormValues((prev) => ({ ...prev, [q.key]: e.target.value }))
                                }
                                className="w-full p-2.5 border border-[#d9d7e2] rounded-xl text-base sm:text-sm"
                              />
                            )}
                          </>
                        )}
                      </div>
                    );
                  })}
              </div>
            </form>
          )}
        </div>

        {/* Sticky Modal Footer for Forms */}
        {!submittedId && isMultiStep && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#e8e6ee] bg-white flex gap-2.5 flex-shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
            <button
              type="button"
              disabled={stepIdx === 0}
              onClick={() => setStepIdx((s) => Math.max(0, s - 1))}
              className="w-1/3 min-h-[46px] rounded-[10px] font-bold text-sm bg-white text-[#2d3082] border border-[#2d3082] disabled:opacity-40"
            >
              이전
            </button>
            <button
              type="submit"
              form="multistep-form"
              disabled={submitting}
              className="flex-1 min-h-[46px] rounded-[10px] font-bold text-sm bg-[#2d3082] text-white disabled:opacity-50"
            >
              {submitting
                ? '제출 중...'
                : stepIdx === formGroups.length - 1
                ? '신청서 제출'
                : '다음 단계'}
            </button>
          </div>
        )}

        {!submittedId && mode === '상담' && (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[#e8e6ee] bg-white flex-shrink-0 pb-[calc(0.875rem+env(safe-area-inset-bottom))] sm:pb-3.5">
            <button
              type="submit"
              form="consult-form"
              disabled={submitting}
              className="w-full min-h-[46px] rounded-[10px] bg-[#2d3082] text-white font-bold text-sm disabled:opacity-50"
            >
              {submitting ? '접수 중...' : '상담 요청 접수'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
