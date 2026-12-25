'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { adoptPortalApi, uploadApi } from '@/lib/api';
import { HOME_CHECKLIST, todayStr } from '@/lib/adoptConfig';
import Button from '@/components/ui/Button';
import { Check, Copy, FileDown, Loader2, Upload, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS, LABEL_CLS, StatusBadge } from './shared';

interface ApplicationCasePanelProps {
  application: any;
  animalName: string;
  notes: any[];
  currentUserName?: string;
  canManagePortal?: boolean;
  onClose?: () => void;
  onRefresh: () => void;
}

type CaseStep = 1 | 2 | 3 | 4 | 5;

const STEPS: { id: CaseStep; label: string }[] = [
  { id: 1, label: '1. 신청서' },
  { id: 2, label: '2. 전화상담' },
  { id: 3, label: '3. 사진 확인' },
  { id: 4, label: '4. 내부 결정' },
  { id: 5, label: '5. 인계·방문' },
];

export default function ApplicationCasePanel({
  application,
  animalName,
  notes,
  currentUserName,
  canManagePortal = true,
  onClose,
  onRefresh,
}: ApplicationCasePanelProps) {
  const isConsultOnly = application.type === '상담';
  const [step, setStep] = useState<CaseStep>(1);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // Step 2: Call note form
  const [callMethod, setCallMethod] = useState('전화');
  const [callResult, setCallResult] = useState('상담 완료');
  const [callContent, setCallContent] = useState('');
  const [callFollowup, setCallFollowup] = useState('');
  const [callNextDate, setCallNextDate] = useState('');
  const [savingCall, setSavingCall] = useState(false);

  // Step 3: Home photos
  const [showPhotoMsg, setShowPhotoMsg] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [updatingPhotos, setUpdatingPhotos] = useState(false);

  // Step 4: Review & Decision
  const [reviewText, setReviewText] = useState('');
  const [savingReview, setSavingReview] = useState(false);
  const [decisionVal, setDecisionVal] = useState('내부 검토 중');
  const [decisionReason, setDecisionReason] = useState('');
  const [savingDecision, setSavingDecision] = useState(false);

  // Step 5: Visit & Handoff
  const [visitDate, setVisitDate] = useState(todayStr());
  const [visitTime, setVisitTime] = useState('14:00');
  const [visitAddress, setVisitAddress] = useState('');
  const [visitStaff, setVisitStaff] = useState(currentUserName || '');
  const [savingVisit, setSavingVisit] = useState(false);
  const [actualDate, setActualDate] = useState(todayStr());
  const [handoffNote, setHandoffNote] = useState('');
  const [handoffChecks, setHandoffChecks] = useState<string[]>([]);
  const [finishingHandoff, setFinishingHandoff] = useState(false);

  const relatedNotes = useMemo(
    () =>
      notes.filter(
        (n) =>
          n.applicationId === application.id ||
          (n.animalId === application.animalId && n.person === application.person)
      ),
    [notes, application.id, application.animalId, application.person]
  );

  const hasCompletedCall = useMemo(
    () =>
      relatedNotes.some(
        (n) =>
          ['전화', '문자/카카오톡', '직접 상담'].includes(n.method) &&
          (!n.result || n.result === '상담 완료')
      ),
    [relatedNotes]
  );

  // Reset all local form state when switching applications (fixes cross-case data leak)
  useEffect(() => {
    setCallMethod('전화');
    setCallResult('상담 완료');
    setCallContent('');
    setCallFollowup('');
    setCallNextDate('');
    setShowPhotoMsg(false);
    setReviewText('');

    setDecisionVal(application.decision || '내부 검토 중');
    setDecisionReason(application.decisionReason || '');
    setVisitDate(application.visit?.date || todayStr());
    setVisitTime(application.visit?.time || '14:00');
    setVisitAddress(application.visit?.address || '');
    setVisitStaff(application.visit?.staff || currentUserName || '');
    setActualDate(application.visit?.actual || todayStr());
    setHandoffNote(application.visit?.note || '');
    setHandoffChecks(application.visit?.checks || []);

    // Auto-select current active workflow step
    if (!isConsultOnly && (application.status === '인계 완료' || application.decision === '승인')) {
      setStep(5);
    } else if (application.photosReviewed) {
      setStep(4);
    } else if (application.homePhotos?.length) {
      setStep(3);
    } else if (application.status && application.status !== '신규 접수') {
      setStep(2);
    } else {
      setStep(1);
    }
  }, [application.id, currentUserName, isConsultOnly]);

  const smsTemplate = `[동물권단체 케어] ${application.person}님, 전화상담에 응해주셔서 감사합니다. 아이가 생활할 거실, 현관, 창문 방충망·안전문 상태가 잘 보이는 가정환경 사진을 회신해 주세요. 확인 후 내부 검토를 진행하겠습니다.`;

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const createdDate = application.createdAt ? new Date(application.createdAt) : new Date();
      const kstDate = new Date(createdDate.getTime() + 9 * 60 * 60 * 1000);
      const ymd = !Number.isNaN(kstDate.getTime())
        ? kstDate.toISOString().slice(0, 10).replace(/-/g, '')
        : todayStr().replace(/-/g, '');
      const safe = (v: string, fb: string) => (v || fb).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').trim().slice(0, 30) || fb;
      const filename = `CARE_${safe(application.type, '신청')}신청서_${safe(animalName, '미지정')}_${safe(application.person, '신청자')}_${ymd}.pdf`;
      await adoptPortalApi.downloadApplicationPdf(application.id, filename);
      toast.success('PDF 파일이 다운로드되었습니다.');
    } catch {
      toast.error('PDF 다운로드에 실패했습니다.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopySms = async () => {
    try {
      await navigator.clipboard.writeText(smsTemplate);
      toast.success('안내 문구가 복사되었습니다.');
    } catch {
      toast.error('복사에 실패했습니다. 직접 선택해 복사해 주세요.');
    }
  };

  const handleCaseCallSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || savingCall) return;
    if (!callContent.trim()) {
      toast.error('상담 내용을 입력해 주세요.');
      return;
    }
    if (callResult !== '상담 완료' && !callNextDate) {
      toast.error('재연락 날짜를 입력해 주세요.');
      return;
    }
    setSavingCall(true);
    try {
      await adoptPortalApi.createNote({
        animalId: application.animalId,
        applicationId: application.id,
        person: application.person,
        method: callMethod,
        result: callResult,
        content: callContent.trim(),
        followup: callFollowup.trim(),
        nextDate: callNextDate || undefined,
      });
      toast.success('상담 기록이 저장되었습니다.');
      setCallContent('');
      setCallFollowup('');
      setCallNextDate('');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '상담 기록 저장에 실패했습니다.');
    } finally {
      setSavingCall(false);
    }
  };

  const handleHomePhotosUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canManagePortal || uploadingPhotos) return;
    const files = Array.from(e.target.files || []).slice(
      0,
      Math.max(0, 5 - (application.homePhotos?.length || 0))
    );
    if (files.length === 0) return;
    setUploadingPhotos(true);
    try {
      const urls: string[] = [];
      for (const f of files) {
        const res = await uploadApi.uploadImage(f);
        urls.push(res.url);
      }
      await adoptPortalApi.updateApplication(application.id, {
        homePhotos: [...(application.homePhotos || []), ...urls],
        photosReviewed: false,
      });
      toast.success(`가정환경 사진 ${urls.length}장 등록됨`);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 업로드에 실패했습니다.');
    } finally {
      setUploadingPhotos(false);
      e.target.value = '';
    }
  };

  const handleRemoveHomePhoto = async (idx: number) => {
    if (!canManagePortal || updatingPhotos) return;
    setUpdatingPhotos(true);
    try {
      const next = (application.homePhotos || []).filter((_: any, i: number) => i !== idx);
      await adoptPortalApi.updateApplication(application.id, {
        homePhotos: next,
        photosReviewed: next.length ? application.photosReviewed : false,
      });
      toast.success('사진이 삭제되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '사진 삭제에 실패했습니다.');
    } finally {
      setUpdatingPhotos(false);
    }
  };

  const handleTogglePhotoReviewed = async (checked: boolean) => {
    if (!canManagePortal || updatingPhotos) return;
    if (checked && !(application.homePhotos?.length > 0)) {
      toast.error('먼저 가정환경 사진을 등록해 주세요.');
      return;
    }
    setUpdatingPhotos(true);
    try {
      await adoptPortalApi.updateApplication(application.id, {
        photosReviewed: checked,
        status: checked ? '내부 검토 중' : application.status,
      });
      toast.success(checked ? '가정환경 사진 확인 완료' : '사진 확인 해제됨');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '상태 변경에 실패했습니다.');
    } finally {
      setUpdatingPhotos(false);
    }
  };

  const handleAddReviewNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || savingReview) return;
    if (!reviewText.trim()) {
      toast.error('내부 의견을 입력해 주세요.');
      return;
    }
    setSavingReview(true);
    try {
      const nextNotes = [
        { date: todayStr(), staff: currentUserName || '활동가', text: reviewText.trim() },
        ...(application.reviewNotes || []),
      ];
      await adoptPortalApi.updateApplication(application.id, { reviewNotes: nextNotes });
      setReviewText('');
      toast.success('내부 의견이 기록되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '의견 저장에 실패했습니다.');
    } finally {
      setSavingReview(false);
    }
  };

  const handleSaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || savingDecision) return;
    if (decisionVal === '승인') {
      if (!hasCompletedCall || !application.homePhotos?.length || !application.photosReviewed) {
        toast.error(
          '승인 전 완료된 전화상담 기록, 가정환경 사진 등록 및 사진 확인 완료가 필요합니다.'
        );
        return;
      }
    }
    if (!decisionReason.trim()) {
      toast.error('결정 사유를 입력해 주세요.');
      return;
    }
    const nextStatus =
      decisionVal === '승인'
        ? '최종 승인'
        : decisionVal === '보류'
        ? '보류'
        : decisionVal === '불가'
        ? '불가'
        : '내부 검토 중';
    setSavingDecision(true);
    try {
      await adoptPortalApi.updateApplication(application.id, {
        decision: decisionVal,
        decisionReason: decisionReason.trim(),
        status: nextStatus,
      });
      toast.success('최종 결정이 저장되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '결정 저장에 실패했습니다.');
    } finally {
      setSavingDecision(false);
    }
  };

  const handleSaveVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || savingVisit) return;
    if (!visitDate || !visitAddress.trim()) {
      toast.error('방문 날짜와 주소를 입력해 주세요.');
      return;
    }
    setSavingVisit(true);
    try {
      await adoptPortalApi.updateApplication(application.id, {
        status: '인계 예정',
        visit: {
          ...(application.visit || {}),
          date: visitDate,
          time: visitTime,
          address: visitAddress.trim(),
          staff: visitStaff.trim() || currentUserName || '활동가',
        },
      });
      toast.success('인계·가정방문 일정이 저장되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일정 저장에 실패했습니다.');
    } finally {
      setSavingVisit(false);
    }
  };

  const handleFinishHandoff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || finishingHandoff) return;
    if (handoffChecks.length < HOME_CHECKLIST.length) {
      toast.error('모든 가정방문 체크리스트를 확인해 주세요.');
      return;
    }
    setFinishingHandoff(true);
    try {
      await adoptPortalApi.finishHandoff(application.id, {
        actual: actualDate,
        checks: handoffChecks,
        note: handoffNote.trim(),
      });
      toast.success('직접 인계 완료 처리 및 추후 연락 일정이 생성되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '인계 완료 처리에 실패했습니다.');
    } finally {
      setFinishingHandoff(false);
    }
  };

  const answersList: { label: string; value: string }[] = application.answers?.length
    ? application.answers
    : [
        { label: '신청 내용', value: application.reason },
        { label: '연락처', value: application.phone },
        { label: '연락 가능 시간', value: application.time },
      ].filter((x) => x.value);

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-4 sm:p-5 border-b border-gray-100 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-lg font-bold text-gray-900 truncate">{application.person}</h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
              {application.type}
            </span>
            <StatusBadge status={application.status} />
          </div>
          <p className="text-xs text-gray-500 mt-1">
            {animalName} · {application.phone || '연락처 없음'} · 접수{' '}
            {application.createdAt?.slice(0, 10)}
          </p>
        </div>
        <div className="flex items-center gap-1.5 flex-shrink-0">
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-korean-200 bg-korean-50 hover:bg-korean-100 text-korean-700 text-xs font-semibold transition-colors whitespace-nowrap disabled:opacity-50"
          >
            {downloadingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <FileDown className="w-3.5 h-3.5" />
            )}
            PDF 저장
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="상세 닫기"
              className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 transition-colors flex-shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* 5-Step Progressive Disclosure Stepper */}
      <div className="px-4 sm:px-5 py-3 bg-gray-50/70 border-b border-gray-100">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
          {STEPS.map((s) => {
            const active = step === s.id;
            const disabled = s.id === 5 && isConsultOnly;
            const done =
              (s.id === 1 && true) ||
              (s.id === 2 && hasCompletedCall) ||
              (s.id === 3 && Boolean(application.photosReviewed)) ||
              (s.id === 4 && application.decision === '승인') ||
              (s.id === 5 && !isConsultOnly && application.status === '인계 완료');
            return (
              <button
                key={s.id}
                type="button"
                disabled={disabled}
                onClick={() => !disabled && setStep(s.id)}
                className={`${
                  s.id === 5 ? 'col-span-2 sm:col-span-1 ' : ''
                }px-2.5 py-2 rounded-xl text-xs font-semibold transition flex items-center justify-center gap-1 min-h-[38px] disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-korean-600 text-white shadow-sm'
                    : done
                    ? 'bg-white text-green-700 border border-green-200 hover:bg-green-50'
                    : 'bg-white text-gray-600 border border-gray-200 hover:bg-gray-100'
                }`}
              >
                {done && !active && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                <span className="truncate">{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step Body */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* STEP 1: 신청서 답변 */}
        {step === 1 && (
          <div className="space-y-3">
            <h4 className="text-sm font-bold text-gray-900">신청서 전체 답변</h4>
            {answersList.length === 0 ? (
              <p className="text-sm text-gray-400 py-4">기록된 답변이 없습니다.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {answersList.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-gray-50 border border-gray-100 space-y-1"
                  >
                    <p className="text-xs font-medium text-gray-500 leading-snug">{item.label}</p>
                    <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">
                      {item.value || '-'}
                    </p>
                  </div>
                ))}
              </div>
            )}
            <div className="flex justify-end pt-2">
              <Button size="sm" onClick={() => setStep(2)}>
                다음: 전화상담 기록 →
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: 전화상담 기록 */}
        {step === 2 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900">전화상담 및 연락 기록</h4>
            {relatedNotes.length > 0 ? (
              <div className="space-y-2">
                {relatedNotes.map((n) => (
                  <div
                    key={n.id}
                    className="p-3 rounded-xl bg-gray-50 border border-gray-100 text-sm space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-gray-500">
                      <span className="font-semibold text-gray-700">
                        {n.date} · {n.method}
                        {n.result ? ` (${n.result})` : ''}
                      </span>
                      <span>{n.staff}</span>
                    </div>
                    <p className="text-gray-800 whitespace-pre-wrap">{n.content}</p>
                    {n.followup && <p className="text-xs text-korean-600">후속: {n.followup}</p>}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-gray-400">아직 등록된 상담 기록이 없습니다.</p>
            )}

            {canManagePortal && (
              <form
                onSubmit={handleCaseCallSubmit}
                className="space-y-3 pt-3 border-t border-gray-100"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={LABEL_CLS}>연락 수단</label>
                    <select
                      value={callMethod}
                      onChange={(e) => setCallMethod(e.target.value)}
                      className={INPUT_CLS}
                    >
                      <option>전화</option>
                      <option>문자/카카오톡</option>
                      <option>직접 상담</option>
                    </select>
                  </div>
                  <div>
                    <label className={LABEL_CLS}>상담 결과</label>
                    <select
                      value={callResult}
                      onChange={(e) => setCallResult(e.target.value)}
                      className={INPUT_CLS}
                    >
                      <option>상담 완료</option>
                      <option>부재중</option>
                      <option>재연락 필요</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className={LABEL_CLS}>상담 내용 *</label>
                  <textarea
                    required
                    rows={3}
                    value={callContent}
                    onChange={(e) => setCallContent(e.target.value)}
                    placeholder="상담에서 확인한 내용을 적어 주세요"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={LABEL_CLS}>후속 메모 (선택)</label>
                    <input
                      value={callFollowup}
                      onChange={(e) => setCallFollowup(e.target.value)}
                      placeholder="예: 사진 제출 요청함"
                      className={INPUT_CLS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLS}>
                      재연락 예정일 {callResult !== '상담 완료' ? '*' : '(선택)'}
                    </label>
                    <input
                      type="date"
                      required={callResult !== '상담 완료'}
                      value={callNextDate}
                      onChange={(e) => setCallNextDate(e.target.value)}
                      className={INPUT_CLS}
                    />
                  </div>
                </div>
                <div className="flex justify-end gap-2">
                  <Button type="submit" loading={savingCall}>
                    상담 기록 저장
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}

        {/* STEP 3: 가정환경 사진 확인 */}
        {step === 3 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-gray-900">가정환경 사진 · 사전 확인</h4>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setShowPhotoMsg((v) => !v)}
              >
                {showPhotoMsg ? '안내 문구 닫기' : '사진 요청 문구 보기'}
              </Button>
            </div>

            {showPhotoMsg && (
              <div className="p-3.5 rounded-xl bg-korean-50/60 border border-korean-100 space-y-2">
                <p className="text-xs text-gray-700 leading-relaxed whitespace-pre-wrap">
                  {smsTemplate}
                </p>
                <Button type="button" size="sm" variant="outline" onClick={handleCopySms}>
                  <Copy className="w-3.5 h-3.5" /> 문구 복사
                </Button>
              </div>
            )}

            {application.homePhotos?.length > 0 && (
              <div className="flex flex-wrap gap-2.5">
                {application.homePhotos.map((src: string, idx: number) => (
                  <div
                    key={idx}
                    className="relative w-24 h-24 rounded-xl overflow-hidden border border-gray-200"
                  >
                    <img src={src} alt="" className="w-full h-full object-cover" />
                    {canManagePortal && (
                      <button
                        type="button"
                        disabled={updatingPhotos}
                        aria-label="사진 삭제"
                        onClick={() => handleRemoveHomePhoto(idx)}
                        className="absolute top-1 right-1 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black disabled:opacity-50"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}

            {canManagePortal && (application.homePhotos?.length || 0) < 5 && (
              <label className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-dashed border-gray-200 rounded-xl text-sm text-gray-600 hover:border-korean-400 hover:bg-korean-50/40 cursor-pointer transition-colors">
                <Upload className="w-4 h-4 text-korean-600" />
                <span>
                  {uploadingPhotos
                    ? '사진 업로드 중...'
                    : `가정환경 사진 등록 (${application.homePhotos?.length || 0}/5장)`}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploadingPhotos}
                  onChange={handleHomePhotosUpload}
                  className="hidden"
                />
              </label>
            )}

            <label
              className={`flex items-center gap-3 p-3.5 rounded-xl bg-gray-50 border border-gray-200 ${
                canManagePortal ? 'cursor-pointer' : 'opacity-75 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={updatingPhotos || !canManagePortal}
                checked={Boolean(application.photosReviewed)}
                onChange={(e) => handleTogglePhotoReviewed(e.target.checked)}
                className="w-5 h-5 accent-korean-600 flex-shrink-0"
              />
              <span className="text-sm font-semibold text-gray-800">
                가정환경 사진 확인 완료 (현관·창문·생활공간 안전 확인)
              </span>
            </label>
          </div>
        )}

        {/* STEP 4: 내부 검토 및 최종 결정 */}
        {step === 4 && (
          <div className="space-y-4">
            <h4 className="text-sm font-bold text-gray-900">내부 검토 및 최종 결정</h4>

            {/* Pre-check checklist indicator */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div
                className={`p-2.5 rounded-xl border ${
                  hasCompletedCall
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-gray-50 border-gray-200 text-gray-500'
                }`}
              >
                {hasCompletedCall ? '✓' : '○'} 전화상담 완료
              </div>
              <div
                className={`p-2.5 rounded-xl border ${
                  application.homePhotos?.length > 0
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-gray-50 border-gray-200 text-gray-500'
                }`}
              >
                {application.homePhotos?.length > 0 ? '✓' : '○'} 가정환경 사진 등록
              </div>
              <div
                className={`p-2.5 rounded-xl border ${
                  application.photosReviewed
                    ? 'bg-green-50 border-green-200 text-green-700'
                    : 'bg-gray-50 border-gray-200 text-gray-500'
                }`}
              >
                {application.photosReviewed ? '✓' : '○'} 사진 확인 완료
              </div>
            </div>

            {/* Internal Review Notes */}
            <div className="space-y-2">
              <p className="text-xs font-semibold text-gray-700">팀 내부 의견</p>
              {application.reviewNotes?.length > 0 && (
                <div className="space-y-1.5">
                  {application.reviewNotes.map((rn: any, i: number) => (
                    <div
                      key={i}
                      className="p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-xs flex justify-between gap-2"
                    >
                      <span className="text-gray-800">{rn.text}</span>
                      <span className="text-gray-400 flex-shrink-0">
                        {rn.staff} · {rn.date}
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {canManagePortal && (
                <form onSubmit={handleAddReviewNote} className="flex gap-2">
                  <input
                    value={reviewText}
                    onChange={(e) => setReviewText(e.target.value)}
                    placeholder="내부 검토 의견 입력..."
                    className={`${INPUT_CLS} flex-1 min-w-0`}
                  />
                  <Button
                    type="submit"
                    variant="secondary"
                    loading={savingReview}
                    className="whitespace-nowrap flex-shrink-0"
                  >
                    의견 추가
                  </Button>
                </form>
              )}
            </div>

            {/* Final Decision Form */}
            {canManagePortal ? (
              <form
                onSubmit={handleSaveDecision}
                className="space-y-3 pt-3 border-t border-gray-100"
              >
                <div>
                  <label className={LABEL_CLS}>최종 결정</label>
                  <select
                    value={decisionVal}
                    onChange={(e) => setDecisionVal(e.target.value)}
                    className={INPUT_CLS}
                  >
                    <option>내부 검토 중</option>
                    <option>승인</option>
                    <option>보류</option>
                    <option>불가</option>
                  </select>
                </div>
                <div>
                  <label className={LABEL_CLS}>결정 사유 *</label>
                  <textarea
                    required
                    rows={2}
                    value={decisionReason}
                    onChange={(e) => setDecisionReason(e.target.value)}
                    placeholder="결정 사유를 구체적으로 기록해 주세요"
                    className={INPUT_CLS}
                  />
                </div>
                <div className="flex justify-end">
                  <Button type="submit" loading={savingDecision}>
                    최종 결정 저장
                  </Button>
                </div>
              </form>
            ) : (
              <div className="pt-3 border-t border-gray-100 text-xs text-gray-600 space-y-1">
                <p>
                  <strong className="text-gray-800">최종 결정:</strong>{' '}
                  {application.decision || '내부 검토 중'}
                </p>
                {application.decisionReason && (
                  <p>
                    <strong className="text-gray-800">결정 사유:</strong>{' '}
                    {application.decisionReason}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* STEP 5: 직접 인계 및 가정방문 */}
        {step === 5 && (
          <div className="space-y-5">
            {isConsultOnly ? (
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-600">
                상담 요청 건은 직접 인계·가정방문 절차가 적용되지 않습니다.
              </div>
            ) : (
              <>
                {application.decision !== '승인' && application.status !== '인계 완료' && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    4단계에서 최종 결정을 <strong>승인</strong>으로 저장한 뒤 인계 일정을 진행해 주세요.
                  </div>
                )}

                {canManagePortal ? (
                  <form onSubmit={handleSaveVisit} className="space-y-3">
                    <h4 className="text-sm font-bold text-gray-900">인계 · 가정방문 일정</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={LABEL_CLS}>방문 날짜 *</label>
                        <input
                          type="date"
                          required
                          value={visitDate}
                          onChange={(e) => setVisitDate(e.target.value)}
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>방문 시간</label>
                        <input
                          type="time"
                          value={visitTime}
                          onChange={(e) => setVisitTime(e.target.value)}
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className={LABEL_CLS}>방문 주소 *</label>
                        <input
                          required
                          value={visitAddress}
                          onChange={(e) => setVisitAddress(e.target.value)}
                          placeholder="인계 및 가정방문 주소"
                          className={INPUT_CLS}
                        />
                      </div>
                      <div>
                        <label className={LABEL_CLS}>담당 활동가</label>
                        <input
                          value={visitStaff}
                          onChange={(e) => setVisitStaff(e.target.value)}
                          placeholder="담당자 이름"
                          className={INPUT_CLS}
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" variant="outline" loading={savingVisit}>
                        인계 일정 저장
                      </Button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-1.5 text-xs text-gray-600">
                    <h4 className="text-sm font-bold text-gray-900">인계 · 가정방문 일정</h4>
                    {application.visit?.date ? (
                      <>
                        <p>
                          <strong className="text-gray-800">예정 일시:</strong>{' '}
                          {application.visit.date} {application.visit.time || ''}
                        </p>
                        {application.visit.address && (
                          <p>
                            <strong className="text-gray-800">방문 주소:</strong>{' '}
                            {application.visit.address}
                          </p>
                        )}
                        {application.visit.staff && (
                          <p>
                            <strong className="text-gray-800">담당 활동가:</strong>{' '}
                            {application.visit.staff}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-gray-400">등록된 인계·가정방문 일정이 없습니다.</p>
                    )}
                  </div>
                )}

                {application.status !== '인계 완료' ? (
                  canManagePortal && (
                    <form
                      onSubmit={handleFinishHandoff}
                      className="space-y-3 pt-4 border-t border-gray-100"
                    >
                      <h4 className="text-sm font-bold text-gray-900">인계 당일 확인 체크리스트</h4>
                      <div className="space-y-2">
                        {HOME_CHECKLIST.map((item) => {
                          const checked = handoffChecks.includes(item);
                          return (
                            <label
                              key={item}
                              className="flex items-center gap-2.5 p-2.5 rounded-xl bg-gray-50 border border-gray-100 text-sm cursor-pointer"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setHandoffChecks((prev) =>
                                    e.target.checked ? [...prev, item] : prev.filter((x) => x !== item)
                                  )
                                }
                                className="w-4 h-4 accent-korean-600 flex-shrink-0"
                              />
                              <span className="text-gray-800">{item}</span>
                            </label>
                          );
                        })}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className={LABEL_CLS}>실제 인계일 *</label>
                          <input
                            type="date"
                            required
                            value={actualDate}
                            onChange={(e) => setActualDate(e.target.value)}
                            className={INPUT_CLS}
                          />
                        </div>
                        <div>
                          <label className={LABEL_CLS}>인계 메모 (선택)</label>
                          <input
                            value={handoffNote}
                            onChange={(e) => setHandoffNote(e.target.value)}
                            placeholder="현장 특이사항"
                            className={INPUT_CLS}
                          />
                        </div>
                      </div>
                      <div className="flex justify-end">
                        <Button type="submit" loading={finishingHandoff}>
                          실제 인계 완료 저장
                        </Button>
                      </div>
                    </form>
                  )
                ) : (
                  <div className="p-4 rounded-xl bg-green-50 border border-green-200 text-sm text-green-800 font-medium">
                    ✓ {application.visit?.actual || ''} 실제 인계가 완료되었습니다.
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
