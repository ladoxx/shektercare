'use client';

import React, { useState } from 'react';
import { adoptPortalApi } from '@/lib/api';
import { todayStr } from '@/lib/adoptConfig';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { MessageSquare, Plus, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS, LABEL_CLS } from './shared';

interface ConsultTabProps {
  animals: any[];
  notes: any[];
  animalName: (id?: string | null) => string;
  canManagePortal?: boolean;
  onRefresh: () => void;
}

export default function ConsultTab({
  animals,
  notes,
  animalName,
  canManagePortal = true,
  onRefresh,
}: ConsultTabProps) {
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [animalId, setAnimalId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [method, setMethod] = useState('전화');
  const [person, setPerson] = useState('');
  const [content, setContent] = useState('');
  const [followup, setFollowup] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [saving, setSaving] = useState(false);

  const resetForm = () => {
    setAnimalId('');
    setDate(todayStr());
    setMethod('전화');
    setPerson('');
    setContent('');
    setFollowup('');
    setNextDate('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || saving) return;
    if (!content.trim()) {
      toast.error('상담 내용을 입력해 주세요.');
      return;
    }
    setSaving(true);
    try {
      await adoptPortalApi.createNote({
        animalId: animalId || undefined,
        date,
        method,
        person: person.trim(),
        content: content.trim(),
        followup: followup.trim(),
        nextDate: nextDate || undefined,
      });
      toast.success('상담 기록이 저장되었습니다.');
      resetForm();
      setShowAdd(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '상담 기록 저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const filtered = notes.filter((n) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return [animalName(n.animalId), n.person, n.content, n.followup, n.staff]
      .join(' ')
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="동물, 신청자, 상담 내용 검색..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        {canManagePortal && (
          <Button onClick={() => setShowAdd(true)} className="w-full sm:w-auto min-h-[42px]">
            <Plus className="w-4 h-4" /> 상담 기록 추가
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center text-gray-400 space-y-2">
            <MessageSquare className="w-10 h-10 mx-auto opacity-30" />
            <p className="text-sm">
              {search.trim()
                ? '검색 조건에 맞는 상담 기록이 없습니다.'
                : '아직 등록된 상담 기록이 없습니다.'}
            </p>
            {search.trim() && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="text-xs font-medium text-korean-600 hover:underline"
              >
                검색 초기화
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {filtered.map((n) => (
              <div key={n.id} className="p-4 sm:p-5 space-y-1.5 hover:bg-gray-50/50 transition-colors">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap min-w-0">
                    <span className="font-semibold text-sm text-gray-900">
                      {animalName(n.animalId)}
                    </span>
                    <span className="text-xs text-gray-500">· {n.person || '미지정'}</span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 whitespace-nowrap">
                      {n.method}
                    </span>
                    {n.result && (
                      <span className="text-xs px-2 py-0.5 rounded-full bg-korean-50 text-korean-700 whitespace-nowrap">
                        {n.result}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-gray-400 whitespace-nowrap">
                    {n.date} · {n.staff}
                  </span>
                </div>
                <p className="text-sm text-gray-700 whitespace-pre-wrap break-words">{n.content}</p>
                {n.followup && (
                  <p className="text-xs text-korean-600 font-medium break-words">
                    후속: {n.followup}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={showAdd}
        onClose={() => setShowAdd(false)}
        title="상담 기록 추가"
        size="md"
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>대상 동물 (선택)</label>
              <select
                value={animalId}
                onChange={(e) => setAnimalId(e.target.value)}
                className={INPUT_CLS}
              >
                <option value="">미지정</option>
                {animals.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>상담일 *</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>연락 수단</label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className={INPUT_CLS}
              >
                <option>전화</option>
                <option>문자/카카오톡</option>
                <option>직접 상담</option>
              </select>
            </div>
            <div>
              <label className={LABEL_CLS}>신청자 이름</label>
              <input
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder="성함 입력"
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>상담 내용 *</label>
            <textarea
              required
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="상담 내용을 기록해 주세요"
              className={INPUT_CLS}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className={LABEL_CLS}>후속 조치 (선택)</label>
              <input
                value={followup}
                onChange={(e) => setFollowup(e.target.value)}
                placeholder="예: 가정방문 일정 조율"
                className={INPUT_CLS}
              />
            </div>
            <div>
              <label className={LABEL_CLS}>다음 연락 예정일 (선택)</label>
              <input
                type="date"
                value={nextDate}
                onChange={(e) => setNextDate(e.target.value)}
                className={INPUT_CLS}
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => setShowAdd(false)}
            >
              취소
            </Button>
            <Button type="submit" loading={saving}>
              기록 저장
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
