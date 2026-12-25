'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { HospitalRecord, MedicalAttachment } from '@/types';
import { dogsApi } from '@/lib/api';
import Button from '@/components/ui/Button';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileText,
  Image as ImageIcon,
  Plus,
  Stethoscope,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';
import toast from 'react-hot-toast';

const RECORD_TYPES = ['진료', '검사', '예방접종', '수술/처치', 'X-Ray/영상', '입원'] as const;

const TYPE_BADGE: Record<string, string> = {
  진료: 'bg-blue-50 text-blue-700 border-blue-200',
  검사: 'bg-purple-50 text-purple-700 border-purple-200',
  예방접종: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  '수술/처치': 'bg-red-50 text-red-700 border-red-200',
  'X-Ray/영상': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  입원: 'bg-orange-50 text-orange-700 border-orange-200',
};

function parseAttachments(raw?: string | null): MedicalAttachment[] {
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function toDateInput(iso?: string | null): string {
  if (!iso) return '';
  return String(iso).slice(0, 10);
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

interface DogMedicalTabProps {
  dogId: string;
  records: HospitalRecord[];
  canEdit: boolean;
  onChanged: () => void;
}

export default function DogMedicalTab({
  dogId,
  records,
  canEdit,
  onChanged,
}: DogMedicalTabProps) {
  const [typeFilter, setTypeFilter] = useState<string>('전체');
  const [showForm, setShowForm] = useState(false);
  const [showMoreFields, setShowMoreFields] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Form state
  const [recordType, setRecordType] = useState<string>('진료');
  const [hospitalDate, setHospitalDate] = useState<string>(todayStr());
  const [returnDate, setReturnDate] = useState<string>('');
  const [hospitalName, setHospitalName] = useState<string>('');
  const [doctorName, setDoctorName] = useState<string>('');
  const [reason, setReason] = useState<string>('');
  const [diagnosis, setDiagnosis] = useState<string>('');
  const [treatment, setTreatment] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [attachments, setAttachments] = useState<MedicalAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Image lightbox state
  const [lightboxImages, setLightboxImages] = useState<MedicalAttachment[]>([]);
  const [lightboxIdx, setLightboxIdx] = useState(0);
  const touchStartX = useRef<number | null>(null);

  const goPrevImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (lightboxImages.length <= 1) return;
    setLightboxIdx((i) => (i - 1 + lightboxImages.length) % lightboxImages.length);
  };

  const goNextImage = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (lightboxImages.length <= 1) return;
    setLightboxIdx((i) => (i + 1) % lightboxImages.length);
  };

  const filteredRecords = useMemo(() => {
    const sorted = [...records].sort(
      (a, b) => new Date(b.hospitalDate).getTime() - new Date(a.hospitalDate).getTime()
    );
    if (typeFilter === '전체') return sorted;
    return sorted.filter((r) => (r.recordType || '진료') === typeFilter);
  }, [records, typeFilter]);

  const hasAutoExpandedRef = useRef(false);

  useEffect(() => {
    hasAutoExpandedRef.current = false;
    setExpandedId(null);
  }, [dogId]);

  // Auto-expand the newest record once on initial load
  useEffect(() => {
    if (!hasAutoExpandedRef.current && filteredRecords.length > 0) {
      hasAutoExpandedRef.current = true;
      setExpandedId(filteredRecords[0].id);
    }
  }, [filteredRecords]);

  useEffect(() => {
    if (lightboxImages.length === 0) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxImages([]);
      else if (e.key === 'ArrowLeft' && lightboxImages.length > 1) {
        setLightboxIdx((i) => (i - 1 + lightboxImages.length) % lightboxImages.length);
      } else if (e.key === 'ArrowRight' && lightboxImages.length > 1) {
        setLightboxIdx((i) => (i + 1) % lightboxImages.length);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener('keydown', onKey);
    };
  }, [lightboxImages.length]);

  const resetForm = () => {
    setEditingId(null);
    setRecordType('진료');
    setHospitalDate(todayStr());
    setReturnDate('');
    setHospitalName('');
    setDoctorName('');
    setReason('');
    setDiagnosis('');
    setTreatment('');
    setNotes('');
    setAttachments([]);
    setShowMoreFields(false);
  };

  const openNewForm = () => {
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (r: HospitalRecord) => {
    setEditingId(r.id);
    setRecordType(r.recordType || '진료');
    setHospitalDate(toDateInput(r.hospitalDate) || todayStr());
    setReturnDate(toDateInput(r.returnDate));
    setHospitalName(r.hospitalName || '');
    setDoctorName(r.doctorName || '');
    setReason(r.reason || '');
    setDiagnosis(r.diagnosis || '');
    setTreatment(r.treatment || '');
    setNotes(r.notes || '');
    setAttachments(parseAttachments(r.attachments));
    setShowMoreFields(Boolean(r.returnDate || r.doctorName || r.diagnosis || r.treatment || r.notes));
    setShowForm(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    try {
      const res = await dogsApi.uploadMedicalFiles(dogId, files);
      const uploaded: MedicalAttachment[] = res.files || [];
      setAttachments((prev) => [...prev, ...uploaded]);
      toast.success(`${uploaded.length}개 파일이 첨부되었습니다.`);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '파일 업로드에 실패했습니다.');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reason.trim() && !diagnosis.trim() && attachments.length === 0) {
      toast.error('진료 내용 또는 차트 파일을 하나 이상 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        recordType,
        hospitalDate,
        returnDate: returnDate || null,
        hospitalName,
        doctorName,
        reason,
        diagnosis,
        treatment,
        notes,
        attachments,
      };
      if (editingId) {
        await dogsApi.updateHospitalRecord(dogId, editingId, payload);
        toast.success('진료 기록이 수정되었습니다.');
      } else {
        await dogsApi.createHospitalRecord(dogId, payload);
        toast.success('진료 기록이 추가되었습니다.');
      }
      setShowForm(false);
      resetForm();
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (recordId: string) => {
    if (!confirm('이 병원 · 검사 기록을 삭제하시겠습니까?')) return;
    setDeletingId(recordId);
    try {
      await dogsApi.deleteHospitalRecord(dogId, recordId);
      toast.success('기록이 삭제되었습니다.');
      if (expandedId === recordId) setExpandedId(null);
      onChanged();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제에 실패했습니다.');
    } finally {
      setDeletingId(null);
    }
  };

  const inputCls =
    'w-full border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-korean-500';

  return (
    <div className="space-y-3.5">
      {/* Clean Single-Row Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold text-gray-500 whitespace-nowrap">
            총 <strong className="text-gray-900">{filteredRecords.length}</strong>건
          </span>
          {records.length > 0 && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              aria-label="기록 구분 필터"
              className="border border-gray-200 rounded-lg px-2.5 py-1 text-xs font-medium text-gray-700 bg-gray-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
            >
              <option value="전체">전체 구분 ({records.length})</option>
              {RECORD_TYPES.map((t) => {
                const count = records.filter((r) => (r.recordType || '진료') === t).length;
                return (
                  <option key={t} value={t}>
                    {t} ({count})
                  </option>
                );
              })}
            </select>
          )}
        </div>

        {canEdit && !showForm && (
          <Button size="sm" onClick={openNewForm}>
            <Plus className="w-3.5 h-3.5" />
            기록 추가
          </Button>
        )}
      </div>

      {/* Streamlined Add / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSave}
          className="bg-gray-50/90 border border-gray-200 rounded-2xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-gray-900">
              {editingId ? '기록 수정' : '새 병원 · 검사 기록'}
            </h4>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
              aria-label="닫기"
              className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Essential Row 1: Type + Date */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">구분</label>
              <select
                value={recordType}
                onChange={(e) => setRecordType(e.target.value)}
                className={inputCls}
              >
                {RECORD_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">날짜 *</label>
              <input
                type="date"
                required
                value={hospitalDate}
                onChange={(e) => setHospitalDate(e.target.value)}
                className={inputCls}
              />
            </div>
          </div>

          {/* Essential Row 2: Title + Hospital */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">진료 · 검사 내용</label>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="예: 혈액검사, X-Ray, 심장사상충 1차"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">동물병원</label>
              <input
                value={hospitalName}
                onChange={(e) => setHospitalName(e.target.value)}
                placeholder="예: 미래동물병원"
                className={inputCls}
              />
            </div>
          </div>

          {/* Chart / Photo / PDF Upload (Front & Center) */}
          <div>
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2">
                {attachments.map((att, idx) => (
                  <div
                    key={`${att.url}-${idx}`}
                    className="relative rounded-xl border border-gray-200 bg-white overflow-hidden"
                  >
                    {att.type === 'pdf' ? (
                      <div className="px-2.5 py-2 pr-7 flex items-center gap-1.5 text-xs text-gray-700 max-w-[160px]">
                        <FileText className="w-4 h-4 text-red-500 flex-shrink-0" />
                        <span className="truncate">{att.name}</span>
                      </div>
                    ) : (
                      <img src={att.url} alt={att.name} className="w-16 h-16 object-cover" />
                    )}
                    <button
                      type="button"
                      aria-label="첨부 삭제"
                      onClick={() => setAttachments((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <label className="flex items-center justify-center gap-2 px-3 py-2.5 border border-dashed border-gray-300 rounded-xl text-xs font-medium text-gray-600 bg-white hover:border-korean-500 cursor-pointer transition">
              <Upload className="w-4 h-4 text-korean-600 flex-shrink-0" />
              <span>
                {uploading
                  ? '업로드 중...'
                  : `차트 · 검사표 사진 / PDF 첨부${attachments.length ? ` (${attachments.length})` : ''}`}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                multiple
                disabled={uploading}
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          {/* Collapsible Optional Details */}
          <div className="pt-0.5">
            <button
              type="button"
              onClick={() => setShowMoreFields((v) => !v)}
              className="text-xs font-semibold text-korean-600 hover:text-korean-700 inline-flex items-center gap-1"
            >
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform ${showMoreFields ? 'rotate-180' : ''}`}
              />
              {showMoreFields ? '상세 항목 접기' : '진단 · 처방 · 퇴원일 등 상세 입력 (선택)'}
            </button>

            {showMoreFields && (
              <div className="mt-2.5 pt-2.5 border-t border-gray-200/80 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">담당 수의사</label>
                    <input
                      value={doctorName}
                      onChange={(e) => setDoctorName(e.target.value)}
                      placeholder="예: 이성준"
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">퇴원일</label>
                    <input
                      type="date"
                      value={returnDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className={inputCls}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">검사 결과 / 진단</label>
                  <textarea
                    rows={2}
                    value={diagnosis}
                    onChange={(e) => setDiagnosis(e.target.value)}
                    placeholder="주요 검사 수치나 진단 요약"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">처치 / 처방약</label>
                  <textarea
                    rows={2}
                    value={treatment}
                    onChange={(e) => setTreatment(e.target.value)}
                    placeholder="수액, 주사, 복용약 등"
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">메모</label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="다음 내원 일정 또는 특이사항"
                    className={inputCls}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-200">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false);
                resetForm();
              }}
            >
              취소
            </Button>
            <Button type="submit" size="sm" loading={saving} disabled={uploading}>
              {editingId ? '수정 저장' : '저장'}
            </Button>
          </div>
        </form>
      )}

      {/* Clean Accordion Timeline List */}
      {filteredRecords.length === 0 ? (
        <div className="py-10 text-center text-gray-400 border border-dashed border-gray-200 rounded-2xl">
          <Stethoscope className="w-8 h-8 mx-auto mb-2 opacity-30" />
          <p className="text-sm text-gray-500">등록된 병원 · 검사 기록이 없습니다.</p>
          {canEdit && !showForm && (
            <button
              type="button"
              onClick={openNewForm}
              className="mt-2 text-xs font-semibold text-korean-600 hover:underline"
            >
              + 첫 기록 추가하기
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filteredRecords.map((r) => {
            const atts = parseAttachments(r.attachments);
            const imgAtts = atts.filter((a) => a.type !== 'pdf');
            const pdfAtts = atts.filter((a) => a.type === 'pdf');
            const badgeCls =
              TYPE_BADGE[r.recordType || '진료'] || 'bg-gray-100 text-gray-700 border-gray-200';
            const isOpen = expandedId === r.id;

            return (
              <div
                key={r.id}
                className={`bg-white border rounded-2xl transition-all ${
                  isOpen ? 'border-korean-200 shadow-sm' : 'border-gray-200/80 hover:border-gray-300'
                }`}
              >
                {/* Compact Header Row */}
                <button
                  type="button"
                  onClick={() => setExpandedId(isOpen ? null : r.id)}
                  className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-full border whitespace-nowrap flex-shrink-0 ${badgeCls}`}
                      >
                        {r.recordType || '진료'}
                      </span>
                      <span className="font-semibold text-sm text-gray-900 truncate">
                        {r.reason || '병원 진료 기록'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-gray-500 flex-wrap">
                      <span className="whitespace-nowrap">
                        {toDateInput(r.hospitalDate)}
                        {r.returnDate ? ` ~ ${toDateInput(r.returnDate)}` : ''}
                      </span>
                      {r.hospitalName && <span className="truncate">· {r.hospitalName}</span>}
                      {atts.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[11px] text-korean-600 font-medium whitespace-nowrap">
                          <ImageIcon className="w-3 h-3" />
                          {atts.length}
                        </span>
                      )}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-gray-400 flex-shrink-0 transition-transform ${
                      isOpen ? 'rotate-180 text-korean-600' : ''
                    }`}
                  />
                </button>

                {/* Expanded Details */}
                {isOpen && (
                  <div className="px-3.5 pb-3.5 pt-2 border-t border-gray-100 space-y-2.5">
                    {(r.doctorName || r.diagnosis || r.treatment || r.notes) && (
                      <div className="space-y-1.5 text-xs text-gray-700">
                        {r.doctorName && (
                          <p>
                            <span className="text-gray-400 mr-1.5">담당의</span>
                            <span className="font-medium text-gray-800">{r.doctorName}</span>
                          </p>
                        )}
                        {r.diagnosis && (
                          <div className="bg-gray-50 rounded-xl px-3 py-2 whitespace-pre-wrap">
                            <span className="font-semibold text-gray-900 block mb-0.5">검사 · 진단</span>
                            {r.diagnosis}
                          </div>
                        )}
                        {r.treatment && (
                          <div className="bg-gray-50 rounded-xl px-3 py-2 whitespace-pre-wrap">
                            <span className="font-semibold text-gray-900 block mb-0.5">처치 · 처방</span>
                            {r.treatment}
                          </div>
                        )}
                        {r.notes && (
                          <p className="text-gray-500 whitespace-pre-wrap pt-0.5">{r.notes}</p>
                        )}
                      </div>
                    )}

                    {/* Chart Images */}
                    {imgAtts.length > 0 && (
                      <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                        {imgAtts.map((img, idx) => (
                          <button
                            key={`${img.url}-${idx}`}
                            type="button"
                            onClick={() => {
                              setLightboxImages(imgAtts);
                              setLightboxIdx(idx);
                            }}
                            className="group relative aspect-square rounded-lg overflow-hidden border border-gray-200 bg-gray-100"
                          >
                            <img
                              src={img.url}
                              alt={img.name}
                              loading="lazy"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                            <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 flex items-center justify-center transition">
                              <ZoomIn className="w-4 h-4 text-white opacity-0 group-hover:opacity-100 transition" />
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* PDF Attachments */}
                    {pdfAtts.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {pdfAtts
                          .filter((pdf) => typeof pdf.url === 'string' && (pdf.url.startsWith('/uploads/') || /^https?:\/\//i.test(pdf.url)))
                          .map((pdf, idx) => (
                          <a
                            key={`${pdf.url}-${idx}`}
                            href={pdf.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-xs font-medium text-red-700 hover:bg-red-100 transition"
                          >
                            <FileText className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate max-w-[180px]">{pdf.name}</span>
                          </a>
                        ))}
                      </div>
                    )}

                    {/* Subtle Footer Actions */}
                    {canEdit && (
                      <div className="flex justify-end gap-1.5 pt-1.5 border-t border-gray-100">
                        <button
                          type="button"
                          onClick={() => openEditForm(r)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium text-gray-600 hover:text-korean-600 hover:bg-gray-100 inline-flex items-center gap-1 transition"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          수정
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === r.id}
                          onClick={() => handleDelete(r.id)}
                          className="px-2.5 py-1 rounded-lg text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 inline-flex items-center gap-1 transition disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          삭제
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fullscreen Chart / X-Ray Lightbox Viewer (Portaled to body) */}
      {lightboxImages.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="차트 이미지 크게 보기"
            onClick={() => setLightboxImages([])}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || lightboxImages.length <= 1) return;
              const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
              const diff = endX - touchStartX.current;
              touchStartX.current = null;
              if (diff > 40) goPrevImage();
              else if (diff < -40) goNextImage();
            }}
            className="fixed inset-0 z-[9999] bg-black/95 flex flex-col justify-between p-3 sm:p-5 select-none"
          >
            {/* Top Bar */}
            <div
              className="flex items-center justify-between gap-3 text-white z-20"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="text-xs sm:text-sm font-medium truncate">
                {lightboxIdx + 1} / {lightboxImages.length} · {lightboxImages[lightboxIdx]?.name}
              </span>
              <button
                type="button"
                onClick={() => setLightboxImages([])}
                aria-label="닫기"
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center flex-shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Main Image + Side Arrows */}
            <div className="relative flex-1 flex items-center justify-center min-h-0 my-2">
              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  aria-label="이전 이미지"
                  onClick={goPrevImage}
                  className="absolute left-1 sm:left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center shadow-lg"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
              )}

              <img
                src={lightboxImages[lightboxIdx]?.url}
                alt={lightboxImages[lightboxIdx]?.name || ''}
                onClick={(e) => e.stopPropagation()}
                className="max-w-full max-h-[72vh] object-contain rounded-lg shadow-2xl"
              />

              {lightboxImages.length > 1 && (
                <button
                  type="button"
                  aria-label="다음 이미지"
                  onClick={goNextImage}
                  className="absolute right-1 sm:right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-black/60 hover:bg-black/80 border border-white/25 text-white flex items-center justify-center shadow-lg"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              )}
            </div>

            {/* Bottom Controls + Thumbnails */}
            {lightboxImages.length > 1 && (
              <div
                className="z-20 flex flex-col items-center gap-2.5 pb-1"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={goPrevImage}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    이전
                  </button>
                  <span className="text-xs font-semibold text-white/80 tabular-nums">
                    {lightboxIdx + 1} / {lightboxImages.length}
                  </span>
                  <button
                    type="button"
                    onClick={goNextImage}
                    className="px-3.5 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-xs font-semibold inline-flex items-center gap-1"
                  >
                    다음
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto max-w-full px-1 py-0.5">
                  {lightboxImages.map((img, i) => (
                    <button
                      key={`${img.url}-${i}`}
                      type="button"
                      onClick={() => setLightboxIdx(i)}
                      className={`w-11 h-11 rounded-lg overflow-hidden border-2 flex-shrink-0 transition ${
                        i === lightboxIdx
                          ? 'border-white scale-105 opacity-100'
                          : 'border-transparent opacity-50 hover:opacity-85'
                      }`}
                    >
                      <img src={img.url} alt={img.name} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>,
          document.body
        )}
    </div>
  );
}
