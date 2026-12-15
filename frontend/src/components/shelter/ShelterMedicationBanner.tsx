'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { sheltersApi } from '@/lib/api';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import {
  Calendar,
  CheckCircle2,
  Edit3,
  Lock,
  Pill,
  Plus,
  Settings,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';

export interface ShelterMedicationItem {
  id: string;
  name: string;
  cycle: 'MONTHLY' | 'YEARLY';
  nextDate: string; // YYYY-MM-DD
  lastGivenDate?: string;
  dosageNote?: string;
}

interface ShelterMedicationBannerProps {
  shelterId: string;
  shelterName?: string;
  canManage: boolean; // SUPER_ADMIN / SHELTER_ADMIN only
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function getDaysDiff(targetYmd: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(targetYmd)) return null;
  const [y, m, d] = targetYmd.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(y, m - 1, d);
  return Math.round((target.getTime() - today.getTime()) / 86400000);
}

function addCycle(ymd: string, cycle: 'MONTHLY' | 'YEARLY'): string {
  const base = /^\d{4}-\d{2}-\d{2}$/.test(ymd) ? ymd : todayStr();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  if (cycle === 'YEARLY') dt.setFullYear(dt.getFullYear() + 1);
  else dt.setMonth(dt.getMonth() + 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

export default function ShelterMedicationBanner({
  shelterId,
  shelterName,
  canManage,
}: ShelterMedicationBannerProps) {
  const [items, setItems] = useState<ShelterMedicationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showManageModal, setShowManageModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Form state inside Manage Modal
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [cycle, setCycle] = useState<'MONTHLY' | 'YEARLY'>('MONTHLY');
  const [nextDate, setNextDate] = useState(todayStr());
  const [dosageNote, setDosageNote] = useState('');

  const load = useCallback(async () => {
    try {
      const res = await sheltersApi.getMedications(shelterId);
      setItems(Array.isArray(res?.medications) ? res.medications : []);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [shelterId]);

  useEffect(() => {
    load();
  }, [load]);

  const sortedItems = useMemo(() => {
    return [...items].sort((a, b) => (a.nextDate || '9999-99-99').localeCompare(b.nextDate || '9999-99-99'));
  }, [items]);

  const urgentCount = useMemo(() => {
    return sortedItems.filter((m) => {
      const diff = getDaysDiff(m.nextDate);
      return diff !== null && diff <= 7;
    }).length;
  }, [sortedItems]);

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setCycle('MONTHLY');
    setNextDate(todayStr());
    setDosageNote('');
  };

  const persistList = async (nextList: ShelterMedicationItem[], successMsg: string) => {
    setSaving(true);
    try {
      const res = await sheltersApi.saveMedications(shelterId, nextList);
      setItems(Array.isArray(res?.medications) ? res.medications : nextList);
      toast.success(successMsg);
      return true;
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('약품 이름을 입력해 주세요.');
      return;
    }
    if (!nextDate) {
      toast.error('투약 예정일을 선택해 주세요.');
      return;
    }
    const nextList = editingId
      ? items.map((it) =>
          it.id === editingId
            ? { ...it, name: name.trim(), cycle, nextDate, dosageNote: dosageNote.trim() }
            : it
        )
      : [
          ...items,
          {
            id: `med_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            name: name.trim(),
            cycle,
            nextDate,
            dosageNote: dosageNote.trim(),
          },
        ];

    const ok = await persistList(
      nextList,
      editingId ? '투약 일정이 수정되었습니다.' : '투약 일정이 추가되었습니다.'
    );
    if (ok) resetForm();
  };

  const handleDelete = async (id: string) => {
    const nextList = items.filter((it) => it.id !== id);
    await persistList(nextList, '투약 일정이 삭제되었습니다.');
    if (editingId === id) resetForm();
  };

  const handleMarkDone = async (item: ShelterMedicationItem) => {
    const today = todayStr();
    const advancedDate = addCycle(today, item.cycle);
    const nextList = items.map((it) =>
      it.id === item.id ? { ...it, lastGivenDate: today, nextDate: advancedDate } : it
    );
    await persistList(
      nextList,
      `"${item.name}" 투약 완료! 다음 예정일: ${advancedDate}`
    );
  };

  if (loading) return null;

  // Non-admins see nothing if no medications are registered yet
  if (items.length === 0 && !canManage) return null;

  return (
    <>
      <div
        className={`rounded-2xl border p-4 shadow-sm transition-colors ${
          urgentCount > 0
            ? 'bg-gradient-to-r from-amber-50/90 via-white to-white border-amber-200'
            : 'bg-white border-gray-100'
        }`}
      >
        {/* Top Row */}
        <div className="flex items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`w-8 h-8 rounded-xl flex items-center justify-center flex-shrink-0 ${
                urgentCount > 0
                  ? 'bg-amber-100 text-amber-700'
                  : 'bg-korean-50 text-korean-600'
              }`}
            >
              <Pill className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm sm:text-base font-bold text-gray-900 whitespace-nowrap">
                  정기 투약 · 예방 일정
                </h2>
                {urgentCount > 0 && (
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 whitespace-nowrap">
                    <span className="relative flex w-2 h-2 flex-shrink-0">
                      <span className="absolute inset-0 rounded-full bg-red-500 animate-urgent-dot" />
                      <span className="relative inline-flex rounded-full w-2 h-2 bg-red-600" />
                    </span>
                    투약 임박 {urgentCount}건
                  </span>
                )}
              </div>
              <p className="text-[11px] text-gray-500">
                월간(심장사상충·구충) 및 연간(예방접종) 투약 날짜와 약품 안내
              </p>
            </div>
          </div>

          {canManage ? (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                resetForm();
                setShowManageModal(true);
              }}
            >
              <Settings className="w-3.5 h-3.5" />
              <span className="sm:hidden">관리</span>
              <span className="hidden sm:inline">일정 관리</span>
            </Button>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-[11px] text-gray-400 whitespace-nowrap"
              title="관리자만 약품명 및 일정을 변경할 수 있습니다"
            >
              <Lock className="w-3 h-3" />
              관리자 전용 편집
            </span>
          )}
        </div>

        {/* Schedule Cards */}
        {sortedItems.length === 0 ? (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 px-3.5 py-3">
            <p className="text-xs text-gray-500">
              등록된 월간·연간 투약 일정이 없습니다. (예: 하트가드, 브라벡토, 종합백신, 광견병)
            </p>
            {canManage && (
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowManageModal(true);
                }}
                className="text-xs font-bold text-korean-600 hover:underline whitespace-nowrap flex-shrink-0"
              >
                + 일정 등록
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {sortedItems.map((m) => {
              const diff = getDaysDiff(m.nextDate);
              const isOverdue = diff !== null && diff < 0;
              const isToday = diff === 0;
              const isSoon = diff !== null && diff > 0 && diff <= 7;

              const ddayText =
                diff === null
                  ? ''
                  : isOverdue
                  ? `${Math.abs(diff)}일 지남`
                  : isToday
                  ? '오늘 투약'
                  : `D-${diff}`;

              const cardStyle = isOverdue || isToday
                ? 'bg-red-50/70 border-red-200'
                : isSoon
                ? 'bg-amber-50/70 border-amber-200'
                : 'bg-gray-50/70 border-gray-200/80';

              const ddayBadge = isOverdue || isToday
                ? 'bg-red-600 text-white'
                : isSoon
                ? 'bg-amber-500 text-white'
                : 'bg-korean-100 text-korean-700';

              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2 ${cardStyle}`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${
                          m.cycle === 'YEARLY'
                            ? 'bg-purple-100 text-purple-700'
                            : 'bg-blue-100 text-blue-700'
                        }`}
                      >
                        {m.cycle === 'YEARLY' ? '연간' : '월간'}
                      </span>
                      {ddayText && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${ddayBadge}`}>
                          {ddayText}
                        </span>
                      )}
                    </div>

                    <p className="text-sm font-bold text-gray-900 leading-snug">{m.name}</p>

                    <div className="flex items-center gap-1.5 text-xs text-gray-600">
                      <Calendar className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                      <span className="font-semibold">{m.nextDate}</span>
                      {m.lastGivenDate && (
                        <span className="text-[11px] text-gray-400 truncate">
                          (최근 {m.lastGivenDate})
                        </span>
                      )}
                    </div>

                    {m.dosageNote && (
                      <p className="text-[11px] text-gray-500 leading-relaxed">{m.dosageNote}</p>
                    )}
                  </div>

                  {canManage && (
                    <div className="pt-1.5 border-t border-black/5 flex justify-end">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleMarkDone(m)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 px-2 py-1 rounded-lg transition disabled:opacity-50"
                        title="오늘 투약 완료 처리 및 다음 주기 자동 갱신"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        투약 완료 ({m.cycle === 'YEARLY' ? '+1년' : '+1개월'})
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Admin-Only Management Modal */}
      {canManage && (
        <Modal
          isOpen={showManageModal}
          onClose={() => {
            setShowManageModal(false);
            resetForm();
          }}
          title={`${shelterName || '보호소'} 정기 투약 일정 관리`}
          size="md"
        >
          <div className="space-y-4">
            <form
              onSubmit={handleSaveForm}
              className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 space-y-3"
            >
              <p className="text-xs font-bold text-gray-700">
                {editingId ? '투약 일정 수정' : '새 투약 · 예방 일정 추가'}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">주기</label>
                  <select
                    value={cycle}
                    onChange={(e) => setCycle(e.target.value as 'MONTHLY' | 'YEARLY')}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                  >
                    <option value="MONTHLY">월간 (매월)</option>
                    <option value="YEARLY">연간 (매년)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">투약 예정일 *</label>
                  <input
                    type="date"
                    required
                    value={nextDate}
                    onChange={(e) => setNextDate(e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">약품명 *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="예: 심장사상충 (하트가드), 브라벡토, 종합백신, 광견병"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">안내 메모 (선택)</label>
                <input
                  type="text"
                  value={dosageNote}
                  onChange={(e) => setDosageNote(e.target.value)}
                  placeholder="예: 체중별 1정, 사료 급여 후 투약"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                />
              </div>

              <div className="flex justify-end gap-2">
                {editingId && (
                  <Button type="button" variant="ghost" size="sm" onClick={resetForm}>
                    취소
                  </Button>
                )}
                <Button type="submit" size="sm" loading={saving}>
                  <Plus className="w-3.5 h-3.5" />
                  {editingId ? '수정 저장' : '일정 추가'}
                </Button>
              </div>
            </form>

            {/* Existing Schedules */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto">
              <p className="text-xs font-semibold text-gray-500">
                등록된 일정 ({sortedItems.length}건)
              </p>
              {sortedItems.length === 0 ? (
                <p className="text-xs text-gray-400 text-center py-4">등록된 일정이 없습니다.</p>
              ) : (
                sortedItems.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-2 p-3 rounded-xl border border-gray-200 bg-white"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                            m.cycle === 'YEARLY'
                              ? 'bg-purple-100 text-purple-700'
                              : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {m.cycle === 'YEARLY' ? '연간' : '월간'}
                        </span>
                        <p className="text-sm font-semibold text-gray-900 truncate">{m.name}</p>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5">
                        예정일: {m.nextDate}
                        {m.dosageNote ? ` · ${m.dosageNote}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingId(m.id);
                          setName(m.name);
                          setCycle(m.cycle);
                          setNextDate(m.nextDate);
                          setDosageNote(m.dosageNote || '');
                        }}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-korean-600 hover:bg-gray-100"
                        title="수정"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleDelete(m.id)}
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 disabled:opacity-50"
                        title="삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
