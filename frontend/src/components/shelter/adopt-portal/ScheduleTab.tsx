'use client';

import React, { useState } from 'react';
import { adoptPortalApi } from '@/lib/api';
import { TASK_TYPES, todayStr } from '@/lib/adoptConfig';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import { Calendar, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS, LABEL_CLS } from './shared';

interface ScheduleTabProps {
  animals: any[];
  tasks: any[];
  animalName: (id?: string | null) => string;
  canManagePortal?: boolean;
  onOpenApplication: (appId: string) => void;
  onRefresh: () => void;
}

export default function ScheduleTab({
  animals,
  tasks,
  animalName,
  canManagePortal = true,
  onOpenApplication,
  onRefresh,
}: ScheduleTabProps) {
  const today = todayStr();
  const [showAdd, setShowAdd] = useState(false);
  const [showAllDone, setShowAllDone] = useState(false);

  // Add task form
  const [animalId, setAnimalId] = useState('');
  const [type, setType] = useState<string>(TASK_TYPES[0]);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(today);
  const [savingAdd, setSavingAdd] = useState(false);

  // Complete task modal
  const [completingTask, setCompletingTask] = useState<any | null>(null);
  const [completeResult, setCompleteResult] = useState('상담 완료');
  const [completeNext, setCompleteNext] = useState('');
  const [completeNote, setCompleteNote] = useState('');
  const [completeReceived, setCompleteReceived] = useState(false);
  const [savingComplete, setSavingComplete] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const openTasks = tasks.filter((t) => !t.done);
  const doneTasks = tasks.filter((t) => t.done);
  const visibleDoneTasks = showAllDone ? doneTasks : doneTasks.slice(0, 10);

  const openCompleteModal = (task: any) => {
    if (task.type === '직접 인계 및 가정방문' && task.applicationId) {
      onOpenApplication(task.applicationId);
      return;
    }
    setCompletingTask(task);
    setCompleteResult('상담 완료');
    setCompleteNext('');
    setCompleteNote('');
    setCompleteReceived(false);
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || savingAdd) return;
    if (!title.trim()) {
      toast.error('일정 제목을 입력해 주세요.');
      return;
    }
    setSavingAdd(true);
    try {
      await adoptPortalApi.createTask({
        animalId: animalId || undefined,
        type,
        title: title.trim(),
        date,
      });
      toast.success('일정이 등록되었습니다.');
      setTitle('');
      setAnimalId('');
      setDate(today);
      setShowAdd(false);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일정 등록에 실패했습니다.');
    } finally {
      setSavingAdd(false);
    }
  };

  const handleCompleteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManagePortal || !completingTask || savingComplete) return;
    if (completeResult !== '상담 완료' && !completeNext) {
      toast.error('재연락 날짜를 입력해 주세요.');
      return;
    }
    setSavingComplete(true);
    try {
      await adoptPortalApi.completeTask(completingTask.id, {
        result: completeResult,
        nextDate: completeNext || undefined,
        note: completeNote.trim(),
        received: completeReceived,
      });
      toast.success('일정이 완료 처리되었습니다.');
      setCompletingTask(null);
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '완료 처리에 실패했습니다.');
    } finally {
      setSavingComplete(false);
    }
  };

  const handleDeleteTask = async (id: string) => {
    if (!canManagePortal || deletingId) return;
    if (!confirm('이 일정을 삭제하시겠습니까?')) return;
    setDeletingId(id);
    try {
      await adoptPortalApi.deleteTask(id);
      toast.success('일정이 삭제되었습니다.');
      onRefresh();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일정 삭제에 실패했습니다.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-gray-500">
          진행 예정 <strong className="text-gray-900">{openTasks.length}건</strong> · 완료{' '}
          <strong className="text-gray-900">{doneTasks.length}건</strong>
        </p>
        {canManagePortal && (
          <Button onClick={() => setShowAdd(true)} className="min-h-[42px]">
            <Plus className="w-4 h-4" /> 일정 등록
          </Button>
        )}
      </div>

      {/* Pending Tasks */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">예정된 일정 ({openTasks.length}건)</h3>
        </div>
        {openTasks.length === 0 ? (
          <div className="py-12 text-center text-gray-400">
            <Calendar className="w-10 h-10 mx-auto mb-2.5 opacity-30" />
            <p className="text-sm">예정된 일정이 없습니다.</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {openTasks.map((t) => {
              const isOverdue = t.date < today;
              const isToday = t.date === today;
              return (
                <div
                  key={t.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-gray-50/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-gray-900 break-words">
                        {animalName(t.animalId)} · {t.title}
                      </span>
                      {isOverdue && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-50 text-red-700 border border-red-200 whitespace-nowrap">
                          기한 지남
                        </span>
                      )}
                      {isToday && (
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 whitespace-nowrap">
                          오늘
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500 mt-1">
                      {t.date} · {t.type}
                    </p>
                  </div>
                  {canManagePortal && (
                    <div className="flex items-center justify-end gap-2 flex-shrink-0">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={deletingId === t.id}
                        onClick={() => openCompleteModal(t)}
                        className="min-h-[36px]"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> 완료 처리
                      </Button>
                      <button
                        type="button"
                        disabled={Boolean(deletingId)}
                        aria-label="일정 삭제"
                        onClick={() => handleDeleteTask(t.id)}
                        className="p-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Completed Tasks */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-gray-100">
          <h3 className="text-sm font-bold text-gray-900">완료 기록 ({doneTasks.length}건)</h3>
        </div>
        {doneTasks.length === 0 ? (
          <div className="py-10 text-center text-gray-400">
            <CheckCircle2 className="w-9 h-9 mx-auto mb-2 opacity-30" />
            <p className="text-sm">완료된 일정이 없습니다.</p>
          </div>
        ) : (
          <>
            <div className="divide-y divide-gray-100">
              {visibleDoneTasks.map((t) => (
                <div
                  key={t.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-gray-800 break-words">
                      {animalName(t.animalId)} · {t.title}
                    </span>
                    <p className="text-xs text-gray-500 mt-0.5">
                      {t.date} · {t.type}
                    </p>
                  </div>
                  <span className="text-xs bg-green-50 text-green-700 border border-green-200 font-medium px-2.5 py-0.5 rounded-full flex-shrink-0 whitespace-nowrap">
                    완료
                  </span>
                </div>
              ))}
            </div>
            {doneTasks.length > 10 && (
              <div className="p-3 border-t border-gray-100 text-center">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setShowAllDone((v) => !v)}
                >
                  {showAllDone ? '접기' : `완료 기록 ${doneTasks.length - 10}건 더 보기`}
                </Button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Add Task Modal */}
      <Modal isOpen={showAdd} onClose={() => setShowAdd(false)} title="새 일정 등록" size="md">
        <form onSubmit={handleAddTask} className="space-y-3.5">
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
              <label className={LABEL_CLS}>일정 유형</label>
              <select
                value={type}
                onChange={(e) => setType(e.target.value)}
                className={INPUT_CLS}
              >
                {TASK_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className={LABEL_CLS}>일정 제목 *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="예: 1개월 후 근황 확인 전화"
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>예정 날짜 *</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              disabled={savingAdd}
              onClick={() => setShowAdd(false)}
            >
              취소
            </Button>
            <Button type="submit" loading={savingAdd}>
              일정 등록
            </Button>
          </div>
        </form>
      </Modal>

      {/* Complete Task Modal */}
      <Modal
        isOpen={Boolean(completingTask)}
        onClose={() => setCompletingTask(null)}
        title={completingTask ? `일정 완료 처리 · ${completingTask.title}` : '일정 완료 처리'}
        size="md"
      >
        <form onSubmit={handleCompleteSubmit} className="space-y-3.5">
          <div>
            <label className={LABEL_CLS}>처리 결과</label>
            <select
              value={completeResult}
              onChange={(e) => setCompleteResult(e.target.value)}
              className={INPUT_CLS}
            >
              <option>상담 완료</option>
              <option>부재중</option>
              <option>재연락 필요</option>
            </select>
          </div>

          <div>
            <label className={LABEL_CLS}>
              재연락 예정일 {completeResult !== '상담 완료' ? '*' : '(선택)'}
            </label>
            <input
              type="date"
              required={completeResult !== '상담 완료'}
              value={completeNext}
              onChange={(e) => setCompleteNext(e.target.value)}
              className={INPUT_CLS}
            />
          </div>

          <div>
            <label className={LABEL_CLS}>결과 메모 (선택)</label>
            <textarea
              rows={2}
              value={completeNote}
              onChange={(e) => setCompleteNote(e.target.value)}
              placeholder="확인된 내용이나 특이사항을 적어 주세요"
              className={INPUT_CLS}
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-gray-50 border border-gray-200 cursor-pointer text-sm">
            <input
              type="checkbox"
              checked={completeReceived}
              onChange={(e) => setCompleteReceived(e.target.checked)}
              className="w-4 h-4 accent-korean-600 flex-shrink-0"
            />
            <span className="text-gray-800">사진·근황 수신 확인됨</span>
          </label>

          <div className="flex justify-end gap-2 pt-2 border-t border-gray-100">
            <Button
              type="button"
              variant="outline"
              disabled={savingComplete}
              onClick={() => setCompletingTask(null)}
            >
              취소
            </Button>
            <Button type="submit" loading={savingComplete}>
              결과 저장
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
