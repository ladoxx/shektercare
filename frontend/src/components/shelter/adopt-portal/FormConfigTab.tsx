'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ADOPT_FORM_INTRO,
  AdoptQuestion,
  AdoptQuestionGroup,
  CORE_PROTECTED_QUESTION_KEYS,
  getFormGroups,
} from '@/lib/adoptConfig';
import { adoptPortalApi } from '@/lib/api';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Eye,
  FileText,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { INPUT_CLS } from './shared';

interface FormConfigTabProps {
  canManagePortal: boolean;
}

type FormKey = 'adopt' | 'foster';

const KIND_LABELS: Record<AdoptQuestion['kind'], string> = {
  text: '짧은 글',
  area: '긴 글',
  radio: '하나 선택',
  checkboxes: '여러 개 선택',
  select: '목록 선택',
  tel: '전화번호',
  email: '이메일',
  date: '날짜',
  check: '확인 체크',
};

const QUICK_KINDS: AdoptQuestion['kind'][] = ['text', 'area', 'radio', 'checkboxes', 'tel', 'email', 'date', 'select'];
const HAS_OPTIONS_KINDS = new Set<AdoptQuestion['kind']>(['radio', 'checkboxes', 'select']);

function cloneGroups(groups: AdoptQuestionGroup[]): AdoptQuestionGroup[] {
  return groups.map((g) => ({
    title: g.title,
    questions: g.questions.map((q) => ({
      ...q,
      opts: q.opts ? [...q.opts] : [],
    })),
  }));
}

function getDefaultData(formKey: FormKey): { intro: string; groups: AdoptQuestionGroup[] } {
  return {
    intro: formKey === 'adopt' ? ADOPT_FORM_INTRO : '',
    groups: cloneGroups(getFormGroups(formKey === 'adopt' ? '입양' : '임시보호')),
  };
}

interface EditingQuestionState {
  groupIdx: number;
  questionIdx: number | null;
  draft: AdoptQuestion;
  optsText: string;
}

export default function FormConfigTab({ canManagePortal }: FormConfigTabProps) {
  const [formKey, setFormKey] = useState<FormKey>('adopt');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);

  const [savedConfigs, setSavedConfigs] = useState<{
    adopt: { intro: string; groups: AdoptQuestionGroup[]; updatedAt?: string } | null;
    foster: { intro: string; groups: AdoptQuestionGroup[]; updatedAt?: string } | null;
  }>({ adopt: null, foster: null });

  const [intro, setIntro] = useState('');
  const [groups, setGroups] = useState<AdoptQuestionGroup[]>([]);
  const [dirty, setDirty] = useState(false);

  // Accordion: only 1 section open at a time by default (index 0) for a calm, uncluttered view
  const [openGroupIdx, setOpenGroupIdx] = useState<number | null>(0);
  const [introOpen, setIntroOpen] = useState(false);
  const [editingGroupTitleIdx, setEditingGroupTitleIdx] = useState<number | null>(null);
  const [editingQ, setEditingQ] = useState<EditingQuestionState | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const applyFormToEditor = useCallback(
    (
      key: FormKey,
      configs: {
        adopt: { intro: string; groups: AdoptQuestionGroup[]; updatedAt?: string } | null;
        foster: { intro: string; groups: AdoptQuestionGroup[]; updatedAt?: string } | null;
      }
    ) => {
      const custom = configs[key];
      if (custom && Array.isArray(custom.groups) && custom.groups.length > 0) {
        setIntro(typeof custom.intro === 'string' ? custom.intro : '');
        setGroups(cloneGroups(custom.groups));
      } else {
        const def = getDefaultData(key);
        setIntro(def.intro);
        setGroups(def.groups);
      }
      setDirty(false);
      setOpenGroupIdx(0);
      setIntroOpen(false);
      setEditingGroupTitleIdx(null);
    },
    []
  );

  const loadConfig = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adoptPortalApi.getPublicFormConfig();
      const next = {
        adopt: data?.adopt || null,
        foster: data?.foster || null,
      };
      setSavedConfigs(next);
      applyFormToEditor(formKey, next);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '질문 구성을 불러오지 못했습니다.');
      applyFormToEditor(formKey, { adopt: null, foster: null });
    } finally {
      setLoading(false);
    }
  }, [applyFormToEditor, formKey]);

  useEffect(() => {
    loadConfig();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSwitchForm = (nextKey: FormKey) => {
    if (nextKey === formKey) return;
    if (dirty && !confirm('저장하지 않은 변경사항이 있습니다. 이동하시겠습니까?')) {
      return;
    }
    setFormKey(nextKey);
    applyFormToEditor(nextKey, savedConfigs);
  };

  const handleGroupTitleChange = (gi: number, title: string) => {
    setGroups((prev) => prev.map((g, idx) => (idx === gi ? { ...g, title } : g)));
    setDirty(true);
  };

  const handleMoveGroup = (gi: number, dir: -1 | 1) => {
    const target = gi + dir;
    if (target < 0 || target >= groups.length) return;
    setGroups((prev) => {
      const next = [...prev];
      const [item] = next.splice(gi, 1);
      next.splice(target, 0, item);
      return next;
    });
    setOpenGroupIdx(target);
    setDirty(true);
  };

  const handleAddGroup = () => {
    if (groups.length >= 15) {
      toast.error('단계는 최대 15개까지 추가할 수 있습니다.');
      return;
    }
    const nextIdx = groups.length;
    setGroups((prev) => [
      ...prev,
      {
        title: `새 단계 ${prev.length + 1}`,
        questions: [
          {
            key: `q_${Date.now().toString(36)}`,
            label: '새 질문을 입력해 주세요',
            kind: 'text',
            opts: [],
            req: false,
          },
        ],
      },
    ]);
    setOpenGroupIdx(nextIdx);
    setEditingGroupTitleIdx(nextIdx);
    setDirty(true);
  };

  const handleDeleteGroup = (gi: number) => {
    const grp = groups[gi];
    if (!grp) return;
    const hasCore = grp.questions.some((q) => CORE_PROTECTED_QUESTION_KEYS.has(q.key));
    if (hasCore) {
      toast.error('기본 필수 항목(성함·연락처·동물 이름)이 있는 단계는 삭제할 수 없습니다.');
      return;
    }
    if (groups.length <= 1) {
      toast.error('최소 1개 이상의 단계가 필요합니다.');
      return;
    }
    if (!confirm(`"${grp.title}" 단계(질문 ${grp.questions.length}개)를 삭제할까요?`)) {
      return;
    }
    setGroups((prev) => prev.filter((_, idx) => idx !== gi));
    setOpenGroupIdx(Math.max(0, gi - 1));
    setDirty(true);
  };

  const handleMoveQuestion = (gi: number, qi: number, dir: -1 | 1) => {
    const grp = groups[gi];
    if (!grp) return;
    const target = qi + dir;
    if (target < 0 || target >= grp.questions.length) return;
    setGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== gi) return g;
        const qs = [...g.questions];
        const [item] = qs.splice(qi, 1);
        qs.splice(target, 0, item);
        return { ...g, questions: qs };
      })
    );
    setDirty(true);
  };

  const handleDeleteQuestion = (gi: number, qi: number) => {
    const grp = groups[gi];
    const q = grp?.questions[qi];
    if (!grp || !q) return;
    if (CORE_PROTECTED_QUESTION_KEYS.has(q.key)) {
      toast.error('시스템 필수 항목은 삭제할 수 없습니다.');
      return;
    }
    if (grp.questions.length <= 1) {
      toast.error('각 단계에는 질문이 최소 1개 이상 있어야 합니다.');
      return;
    }
    if (!confirm(`이 질문을 삭제할까요?\n"${q.label}"`)) return;
    setGroups((prev) =>
      prev.map((g, idx) =>
        idx === gi ? { ...g, questions: g.questions.filter((_, qIdx) => qIdx !== qi) } : g
      )
    );
    setDirty(true);
    setEditingQ(null);
  };

  const openAddQuestionModal = (gi: number) => {
    setEditingQ({
      groupIdx: gi,
      questionIdx: null,
      draft: {
        key: `q_${Date.now().toString(36)}`,
        label: '',
        kind: 'text',
        opts: [],
        req: true,
        allowOther: false,
        requireAgree: false,
        placeholder: '',
      },
      optsText: '',
    });
  };

  const openEditQuestionModal = (gi: number, qi: number) => {
    const q = groups[gi]?.questions[qi];
    if (!q) return;
    setEditingQ({
      groupIdx: gi,
      questionIdx: qi,
      draft: {
        ...q,
        opts: q.opts ? [...q.opts] : [],
      },
      optsText: (q.opts || []).join('\n'),
    });
  };

  const handleSaveQuestionModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQ) return;
    const label = editingQ.draft.label.trim();
    if (!label) {
      toast.error('질문 내용을 입력해 주세요.');
      return;
    }
    const needsOpts = HAS_OPTIONS_KINDS.has(editingQ.draft.kind);
    const opts = needsOpts
      ? editingQ.optsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      : [];
    if (needsOpts && opts.length === 0) {
      toast.error('선택 항목을 한 줄에 하나씩 입력해 주세요.');
      return;
    }

    const isCore = CORE_PROTECTED_QUESTION_KEYS.has(editingQ.draft.key);
    const savedQ: AdoptQuestion = {
      key: editingQ.draft.key,
      label,
      kind: editingQ.draft.kind,
      opts,
      req: isCore ? true : Boolean(editingQ.draft.req),
      ...(editingQ.draft.kind === 'radio' && editingQ.draft.allowOther ? { allowOther: true } : {}),
      ...(editingQ.draft.kind === 'radio' && editingQ.draft.requireAgree
        ? { requireAgree: true }
        : {}),
      ...(editingQ.draft.placeholder?.trim()
        ? { placeholder: editingQ.draft.placeholder.trim() }
        : {}),
    };

    setGroups((prev) =>
      prev.map((g, idx) => {
        if (idx !== editingQ.groupIdx) return g;
        const qs = [...g.questions];
        if (editingQ.questionIdx === null) {
          qs.push(savedQ);
        } else {
          qs[editingQ.questionIdx] = savedQ;
        }
        return { ...g, questions: qs };
      })
    );
    setDirty(true);
    setEditingQ(null);
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const res = await adoptPortalApi.saveFormConfig(formKey, { intro, groups });
      const nextConfigs = { ...savedConfigs, [formKey]: res.config };
      setSavedConfigs(nextConfigs);
      applyFormToEditor(formKey, nextConfigs);
      toast.success(
        `${formKey === 'adopt' ? '입양' : '임시보호'} 신청서가 저장되었습니다.`
      );
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setSaving(false);
    }
  };

  const handleResetToDefault = async () => {
    if (
      !confirm(
        `${formKey === 'adopt' ? '입양' : '임시보호'} 신청서를 처음 기본 질문으로 되돌릴까요?`
      )
    ) {
      return;
    }
    setResetting(true);
    try {
      await adoptPortalApi.resetFormConfig(formKey);
      const nextConfigs = { ...savedConfigs, [formKey]: null };
      setSavedConfigs(nextConfigs);
      applyFormToEditor(formKey, nextConfigs);
      toast.success('기본 질문으로 복원되었습니다.');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '초기화에 실패했습니다.');
    } finally {
      setResetting(false);
    }
  };

  const totalQuestions = groups.reduce((acc, g) => acc + g.questions.length, 0);
  const isCustomActive = Boolean(savedConfigs[formKey]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-12 flex items-center justify-center">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Clean Sticky Header */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <div className="inline-flex rounded-xl bg-gray-100 p-1">
            {(
              [
                { key: 'adopt', label: '입양 신청서' },
                { key: 'foster', label: '임시보호 신청서' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSwitchForm(item.key)}
                className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition-all ${
                  formKey === item.key
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-gray-400 font-medium">
            {groups.length}단계 · {totalQuestions}개 질문
          </span>
        </div>

        <div className="flex items-center gap-2 justify-end">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs sm:text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Eye className="w-4 h-4 text-gray-500" /> 미리보기
          </button>
          {canManagePortal && (isCustomActive || dirty) && (
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetToDefault}
              title="기본 질문으로 복원"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium text-gray-500 hover:text-gray-800 hover:bg-gray-100 transition-colors disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" /> 복원
            </button>
          )}
          {canManagePortal && (
            <Button
              size="sm"
              onClick={handleSaveAll}
              disabled={saving || !dirty}
              className="px-4"
            >
              <Save className="w-4 h-4" /> {saving ? '저장 중...' : dirty ? '저장하기' : '저장됨'}
            </Button>
          )}
        </div>
      </div>

      {/* Collapsible Intro Notice Card */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <button
          type="button"
          onClick={() => setIntroOpen((v) => !v)}
          className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-gray-50/70 transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-4 h-4 text-korean-600 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-gray-900">신청서 상단 안내문</p>
              {!introOpen && (
                <p className="text-xs text-gray-400 truncate mt-0.5">
                  {intro.trim() || '설정된 안내문이 없습니다 (클릭하여 작성)'}
                </p>
              )}
            </div>
          </div>
          <span className="text-xs font-medium text-gray-400 shrink-0 flex items-center gap-1">
            {introOpen ? '접기' : '편집'}
            {introOpen ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </span>
        </button>
        {introOpen && (
          <div className="px-4 pb-4 pt-1 border-t border-gray-100">
            <textarea
              rows={4}
              disabled={!canManagePortal}
              value={intro}
              onChange={(e) => {
                setIntro(e.target.value);
                setDirty(true);
              }}
              placeholder="신청서 첫 화면 상단에 보여줄 안내문을 입력해 주세요."
              className={`${INPUT_CLS} resize-y text-sm disabled:bg-gray-50`}
            />
          </div>
        )}
      </div>

      {/* Clean Accordion Step List */}
      <div className="space-y-2.5">
        {groups.map((group, gi) => {
          const isOpen = openGroupIdx === gi;
          const hasCore = group.questions.some((q) => CORE_PROTECTED_QUESTION_KEYS.has(q.key));
          const isEditingTitle = editingGroupTitleIdx === gi;

          return (
            <div
              key={`${gi}-${group.title}`}
              className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                isOpen ? 'border-korean-200 shadow-sm' : 'border-gray-100 hover:border-gray-200'
              }`}
            >
              {/* Accordion Header */}
              <div
                onClick={() => {
                  if (!isEditingTitle) setOpenGroupIdx(isOpen ? null : gi);
                }}
                className="px-4 py-3.5 flex items-center justify-between gap-3 cursor-pointer select-none"
              >
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <span
                    className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center shrink-0 ${
                      isOpen
                        ? 'bg-korean-600 text-white'
                        : 'bg-gray-100 text-gray-500'
                    }`}
                  >
                    {gi + 1}
                  </span>

                  {isEditingTitle && canManagePortal ? (
                    <input
                      type="text"
                      autoFocus
                      value={group.title}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => handleGroupTitleChange(gi, e.target.value)}
                      onBlur={() => setEditingGroupTitleIdx(null)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') setEditingGroupTitleIdx(null);
                      }}
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-korean-400 bg-white text-sm font-bold text-gray-900 focus:outline-none"
                    />
                  ) : (
                    <h3 className="text-sm font-bold text-gray-900 truncate">
                      {group.title}
                    </h3>
                  )}

                  <span className="text-xs text-gray-400 shrink-0">
                    {group.questions.length}개
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                  {isOpen && canManagePortal && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditingGroupTitleIdx(isEditingTitle ? null : gi)}
                        title="단계 이름 수정"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={gi === 0}
                        onClick={() => handleMoveGroup(gi, -1)}
                        title="단계 위로 이동"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-25"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        disabled={gi === groups.length - 1}
                        onClick={() => handleMoveGroup(gi, 1)}
                        title="단계 아래로 이동"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-25"
                      >
                        <ChevronDown className="w-4 h-4" />
                      </button>
                      {!hasCore && groups.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleDeleteGroup(gi)}
                          title="단계 삭제"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpenGroupIdx(isOpen ? null : gi)}
                    aria-label="열기/접기"
                    className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4" />
                    ) : (
                      <ChevronRight className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {/* Clean Question Rows */}
              {isOpen && (
                <div className="border-t border-gray-100">
                  <div className="divide-y divide-gray-100">
                    {group.questions.map((q, qi) => {
                      const isCore = CORE_PROTECTED_QUESTION_KEYS.has(q.key);
                      return (
                        <div
                          key={`${q.key}-${qi}`}
                          onClick={() => canManagePortal && openEditQuestionModal(gi, qi)}
                          className={`px-4 py-3 flex items-center justify-between gap-3 transition-colors ${
                            canManagePortal ? 'cursor-pointer hover:bg-gray-50/80' : ''
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="text-sm text-gray-900 leading-snug break-words">
                              {q.label}
                              {q.req && (
                                <span className="text-red-500 font-bold ml-1">*</span>
                              )}
                            </p>
                            <div className="flex items-center gap-2 mt-1 text-xs text-gray-400">
                              <span>{KIND_LABELS[q.kind] || q.kind}</span>
                              {HAS_OPTIONS_KINDS.has(q.kind) && (q.opts?.length || 0) > 0 && (
                                <span>· 선택지 {q.opts?.length}개</span>
                              )}
                              {q.requireAgree && (
                                <span className="text-amber-600 font-medium">· 동의 필수</span>
                              )}
                              {isCore && (
                                <span className="inline-flex items-center gap-0.5 text-indigo-500">
                                  · <Lock className="w-3 h-3" /> 기본
                                </span>
                              )}
                            </div>
                          </div>

                          {canManagePortal && (
                            <div
                              className="flex items-center gap-0.5 shrink-0"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <button
                                type="button"
                                disabled={qi === 0}
                                onClick={() => handleMoveQuestion(gi, qi, -1)}
                                aria-label="위로 이동"
                                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-20"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={qi === group.questions.length - 1}
                                onClick={() => handleMoveQuestion(gi, qi, 1)}
                                aria-label="아래로 이동"
                                className="p-1.5 rounded-lg text-gray-400 hover:text-gray-700 hover:bg-gray-100 disabled:opacity-20"
                              >
                                <ChevronDown className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditQuestionModal(gi, qi)}
                                aria-label="질문 수정"
                                className="p-1.5 rounded-lg text-gray-400 hover:text-korean-600 hover:bg-korean-50"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {canManagePortal && (
                    <div className="px-4 py-2.5 bg-gray-50/50 border-t border-gray-100">
                      <button
                        type="button"
                        onClick={() => openAddQuestionModal(gi)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-korean-600 hover:text-korean-700 py-1 px-2 rounded-lg hover:bg-korean-50 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" /> 질문 추가
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {canManagePortal && (
          <button
            type="button"
            onClick={handleAddGroup}
            className="w-full py-3 rounded-2xl border border-dashed border-gray-300 hover:border-korean-400 hover:bg-korean-50/30 text-xs sm:text-sm font-semibold text-gray-500 hover:text-korean-700 transition-colors flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> 새 단계 추가
          </button>
        )}
      </div>

      {/* Simple Question Edit Modal */}
      <Modal
        isOpen={Boolean(editingQ)}
        onClose={() => setEditingQ(null)}
        title={editingQ?.questionIdx === null ? '질문 추가' : '질문 편집'}
        size="lg"
      >
        {editingQ && (
          <form onSubmit={handleSaveQuestionModal} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                질문 내용
              </label>
              <textarea
                rows={3}
                required
                value={editingQ.draft.label}
                onChange={(e) =>
                  setEditingQ({
                    ...editingQ,
                    draft: { ...editingQ.draft, label: e.target.value },
                  })
                }
                placeholder="신청자에게 물어볼 질문을 입력해 주세요"
                className={`${INPUT_CLS} resize-y`}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                답변 방식
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {QUICK_KINDS.map((k) => {
                  const selected = editingQ.draft.kind === k;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() =>
                        setEditingQ({
                          ...editingQ,
                          draft: { ...editingQ.draft, kind: k },
                        })
                      }
                      className={`px-2.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                        selected
                          ? 'border-korean-600 bg-korean-50 text-korean-700'
                          : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {KIND_LABELS[k]}
                    </button>
                  );
                })}
              </div>
            </div>

            {HAS_OPTIONS_KINDS.has(editingQ.draft.kind) && (
              <div>
                <label className="block text-xs font-semibold text-gray-600 mb-1.5">
                  선택 항목 <span className="font-normal text-gray-400">(한 줄에 하나씩)</span>
                </label>
                <textarea
                  rows={4}
                  value={editingQ.optsText}
                  onChange={(e) => setEditingQ({ ...editingQ, optsText: e.target.value })}
                  placeholder={'네, 동의합니다.\n아니오, 동의하지 않습니다.'}
                  className={`${INPUT_CLS} resize-y text-sm`}
                />
              </div>
            )}

            <div className="rounded-xl bg-gray-50 p-3.5 space-y-2.5">
              <label className="flex items-center justify-between text-sm text-gray-800 cursor-pointer">
                <span>필수 답변</span>
                <input
                  type="checkbox"
                  disabled={CORE_PROTECTED_QUESTION_KEYS.has(editingQ.draft.key)}
                  checked={
                    CORE_PROTECTED_QUESTION_KEYS.has(editingQ.draft.key)
                      ? true
                      : Boolean(editingQ.draft.req)
                  }
                  onChange={(e) =>
                    setEditingQ({
                      ...editingQ,
                      draft: { ...editingQ.draft, req: e.target.checked },
                    })
                  }
                  className="w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
                />
              </label>

              {editingQ.draft.kind === 'radio' && (
                <>
                  <label className="flex items-center justify-between text-sm text-gray-800 cursor-pointer">
                    <span>&quot;기타&quot; 직접 입력 허용</span>
                    <input
                      type="checkbox"
                      checked={Boolean(editingQ.draft.allowOther)}
                      onChange={(e) =>
                        setEditingQ({
                          ...editingQ,
                          draft: { ...editingQ.draft, allowOther: e.target.checked },
                        })
                      }
                      className="w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
                    />
                  </label>
                  <label className="flex items-center justify-between text-sm text-gray-800 cursor-pointer">
                    <span>동의 필수 (&quot;아니오&quot; 선택 시 제출 불가)</span>
                    <input
                      type="checkbox"
                      checked={Boolean(editingQ.draft.requireAgree)}
                      onChange={(e) =>
                        setEditingQ({
                          ...editingQ,
                          draft: { ...editingQ.draft, requireAgree: e.target.checked },
                        })
                      }
                      className="w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
                    />
                  </label>
                </>
              )}
            </div>

            <div className="flex items-center justify-between gap-2 pt-3 border-t border-gray-100">
              <div>
                {editingQ.questionIdx !== null &&
                  !CORE_PROTECTED_QUESTION_KEYS.has(editingQ.draft.key) &&
                  (groups[editingQ.groupIdx]?.questions.length || 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        handleDeleteQuestion(editingQ.groupIdx, editingQ.questionIdx as number)
                      }
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> 이 질문 삭제
                    </button>
                  )}
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" onClick={() => setEditingQ(null)}>
                  취소
                </Button>
                <Button type="submit">적용</Button>
              </div>
            </div>
          </form>
        )}
      </Modal>

      {/* Clean Preview Modal */}
      <Modal
        isOpen={previewOpen}
        onClose={() => setPreviewOpen(false)}
        title={`${formKey === 'adopt' ? '입양' : '임시보호'} 신청서 미리보기`}
        size="4xl"
      >
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          {intro.trim() && (
            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-700 whitespace-pre-line leading-relaxed">
              {intro}
            </div>
          )}
          {groups.map((g, gi) => (
            <div key={gi} className="rounded-xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-gray-50 border-b border-gray-200 font-bold text-sm text-gray-900">
                {gi + 1}. {g.title}
              </div>
              <div className="p-4 space-y-3.5">
                {g.questions.map((q, qi) => (
                  <div key={`${q.key}-${qi}`} className="space-y-1.5">
                    <p className="text-sm font-medium text-gray-900">
                      {q.label}
                      {q.req && <span className="text-red-500 font-bold ml-1">*</span>}
                    </p>
                    {q.kind === 'radio' || q.kind === 'checkboxes' ? (
                      <div className="flex flex-wrap gap-2">
                        {(q.opts || []).map((opt) => (
                          <span
                            key={opt}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-xs text-gray-700"
                          >
                            <span
                              className={`w-3 h-3 border border-gray-300 ${
                                q.kind === 'radio' ? 'rounded-full' : 'rounded-sm'
                              }`}
                            />
                            {opt}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <div className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-xs text-gray-400">
                        {q.placeholder || KIND_LABELS[q.kind]}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
