'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { adoptPortalApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePermission } from '@/hooks/usePermission';
import { todayStr } from '@/lib/adoptConfig';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import {
  Check,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  FileText,
  Globe,
  PawPrint,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import {
  AnimalFormState,
  EMPTY_ANIMAL,
  INPUT_CLS,
  StatusBadge,
} from '@/components/shelter/adopt-portal/shared';
import AnimalFormModal from '@/components/shelter/adopt-portal/AnimalFormModal';
import ImportDogModal from '@/components/shelter/adopt-portal/ImportDogModal';
import ApplicationCasePanel from '@/components/shelter/adopt-portal/ApplicationCasePanel';
import ConsultTab from '@/components/shelter/adopt-portal/ConsultTab';
import ScheduleTab from '@/components/shelter/adopt-portal/ScheduleTab';
import FormConfigTab from '@/components/shelter/adopt-portal/FormConfigTab';

type WorkspaceTab = 'applications' | 'animals' | 'schedule' | 'consult' | 'form-config';

export default function UnifiedAdoptPortalPage() {
  const { user } = useAuth();
  const canViewPortal = usePermission('adopt_portal_view');
  const canManagePortal = usePermission('adopt_portal_manage');
  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'SHELTER_ADMIN';

  const [tab, setTab] = useState<WorkspaceTab>('applications');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const [animals, setAnimals] = useState<any[]>([]);
  const [applications, setApplications] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);

  // Applications tab state
  const [activeAppId, setActiveAppId] = useState<string | null>(null);
  const [mobileCaseOpen, setMobileCaseOpen] = useState(false);
  const [appSearch, setAppSearch] = useState('');
  const [appTypeFilter, setAppTypeFilter] = useState('');
  const [appStatusFilter, setAppStatusFilter] = useState('');
  const [deletingAppId, setDeletingAppId] = useState<string | null>(null);

  // Animals tab state
  const [animalSearch, setAnimalSearch] = useState('');
  const [animalStatusFilter, setAnimalStatusFilter] = useState<
    'active' | '임시보호 중' | '입양 완료' | '비공개' | 'all'
  >('active');
  const [editingAnimal, setEditingAnimal] = useState<AnimalFormState | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [deletingAnimalId, setDeletingAnimalId] = useState<string | null>(null);
  const [copiedAnimalId, setCopiedAnimalId] = useState<string | null>(null);

  const loadWorkspace = useCallback(async () => {
    setLoadError(false);
    setRefreshing(true);
    try {
      const data = await adoptPortalApi.getWorkspace();
      setAnimals(data.animals || []);
      setApplications(data.applications || []);
      setNotes(data.notes || []);
      setTasks(data.tasks || []);
    } catch (err: any) {
      setLoadError(true);
      toast.error(err?.response?.data?.error || '입양 포털 데이터를 불러오지 못했습니다.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (canViewPortal) {
      loadWorkspace();
    } else {
      setLoading(false);
    }
  }, [loadWorkspace, canViewPortal]);

  const animalName = useCallback(
    (id?: string | null) => animals.find((a) => a.id === id)?.name || '미지정 동물',
    [animals]
  );

  const existingDogIds = useMemo(
    () => new Set<string>(animals.map((a) => a.dogId).filter(Boolean)),
    [animals]
  );

  const today = todayStr();

  // Synchronized KPI counts
  const activeRecruitingAnimals = useMemo(
    () => animals.filter((a) => !['임시보호 중', '입양 완료', '비공개'].includes(a.status)),
    [animals]
  );
  const newAppsCount = useMemo(
    () => applications.filter((a) => a.status === '신규 접수').length,
    [applications]
  );
  const dueTasksCount = useMemo(
    () => tasks.filter((t) => !t.done && t.date <= today).length,
    [tasks, today]
  );

  const filteredApplications = useMemo(() => {
    const q = appSearch.trim().toLowerCase();
    return applications.filter((a) => {
      if (appTypeFilter && a.type !== appTypeFilter) return false;
      if (appStatusFilter && a.status !== appStatusFilter) return false;
      if (q) {
        const hay = `${a.person} ${animalName(a.animalId)} ${a.phone || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [applications, appSearch, appTypeFilter, appStatusFilter, animalName]);

  const activeApp = useMemo(
    () => applications.find((a) => a.id === activeAppId) || null,
    [applications, activeAppId]
  );

  const filteredAnimals = useMemo(() => {
    const q = animalSearch.trim().toLowerCase();
    return animals
      .filter((a) => {
        if (animalStatusFilter === 'active') {
          return !['임시보호 중', '입양 완료', '비공개'].includes(a.status);
        }
        if (animalStatusFilter === 'all') return true;
        return a.status === animalStatusFilter;
      })
      .filter((a) => !q || a.name.toLowerCase().includes(q));
  }, [animals, animalStatusFilter, animalSearch]);

  const handleSelectApplication = (id: string) => {
    setActiveAppId(id);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileCaseOpen(true);
    }
  };

  const handleOpenApplicationFromSchedule = (appId: string) => {
    setTab('applications');
    handleSelectApplication(appId);
  };

  const handleDeleteApplication = async (id: string, person: string) => {
    if (!confirm(`"${person}" 신청서를 삭제하시겠습니까?`)) return;
    setDeletingAppId(id);
    try {
      await adoptPortalApi.deleteApplication(id);
      toast.success('신청서가 삭제되었습니다.');
      if (activeAppId === id) {
        setActiveAppId(null);
        setMobileCaseOpen(false);
      }
      loadWorkspace();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제에 실패했습니다.');
    } finally {
      setDeletingAppId(null);
    }
  };

  const handleDeleteAnimal = async (id: string, name: string) => {
    if (!confirm(`"${name}" 공개 프로필을 삭제하시겠습니까?`)) return;
    setDeletingAnimalId(id);
    try {
      await adoptPortalApi.deleteAnimal(id);
      toast.success('프로필이 삭제되었습니다.');
      loadWorkspace();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제에 실패했습니다.');
    } finally {
      setDeletingAnimalId(null);
    }
  };

  const handleCopyAnimalLink = async (id: string, name: string) => {
    const url = `${window.location.origin}/adopt?animal=${id}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedAnimalId(id);
      toast.success(`"${name}" 공개 링크가 복사되었습니다.`);
      setTimeout(() => {
        setCopiedAnimalId((prev) => (prev === id ? null : prev));
      }, 2000);
    } catch {
      toast.error('링크 복사에 실패했습니다. 브라우저 권한을 확인해 주세요.');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-24">
        <LoadingSpinner />
      </div>
    );
  }

  if (!canViewPortal) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 px-6 text-center space-y-2">
        <Globe className="w-10 h-10 mx-auto text-gray-300" />
        <h2 className="text-lg font-bold text-gray-900">입양 포털 관리 접근 권한이 없습니다</h2>
        <p className="text-sm text-gray-500">
          최고 관리자에게 &quot;입양 포털 관리&quot; 권한 부여를 요청해 주세요.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header — matches Shelter standard (adoption/page.tsx) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">입양 포털 관리</h1>
          <p className="text-gray-500 text-sm mt-1">
            공개 입양 프로필, 신청서 심사, 전화상담 및 사후 일정을 관리합니다
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadWorkspace}
            disabled={refreshing}
            aria-label="새로고침"
            className="p-2.5 border border-gray-200 bg-white rounded-xl hover:bg-gray-50 text-gray-600 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          </button>
          <Link
            href="/adopt"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Globe className="w-4 h-4 text-korean-600" />
            공개 페이지
            <ExternalLink className="w-3.5 h-3.5 text-gray-400" />
          </Link>
        </div>
      </div>

      {loadError && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 flex items-center justify-between gap-3">
          <p className="text-sm text-red-700">데이터를 불러오는 중 오류가 발생했습니다.</p>
          <Button size="sm" variant="outline" onClick={loadWorkspace}>
            다시 시도
          </Button>
        </div>
      )}

      {/* 4-Card KPI Summary Bar (replaces redundant 오늘의 업무 tab) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: '신규 신청',
            value: newAppsCount,
            color: 'text-pink-600',
            onClick: () => {
              setTab('applications');
              setAppStatusFilter('신규 접수');
            },
          },
          {
            label: '모집 중 동물',
            value: activeRecruitingAnimals.length,
            color: 'text-korean-600',
            onClick: () => {
              setTab('animals');
              setAnimalStatusFilter('active');
            },
          },
          {
            label: '오늘·지연 일정',
            value: dueTasksCount,
            color: dueTasksCount > 0 ? 'text-red-600' : 'text-amber-600',
            onClick: () => setTab('schedule'),
          },
          {
            label: '상담 기록',
            value: notes.length,
            color: 'text-blue-600',
            onClick: () => setTab('consult'),
          },
        ].map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={kpi.onClick}
            className="bg-white rounded-2xl p-4 sm:p-5 shadow-sm border border-gray-100 text-left hover:border-gray-200 hover:shadow transition-all"
          >
            <p className="text-xs sm:text-sm text-gray-500 font-medium">{kpi.label}</p>
            <p className={`text-2xl sm:text-3xl font-bold mt-1 ${kpi.color}`}>{kpi.value}</p>
          </button>
        ))}
      </div>

      {/* Standard Shelter Segmented Tabs */}
      <div className="grid grid-cols-2 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1 flex-wrap">
        {(
          [
            {
              key: 'applications',
              label: '신청서 · 케이스',
              badge: newAppsCount,
              badgeCls: 'bg-pink-100 text-pink-700',
            },
            {
              key: 'animals',
              label: '공개 프로필',
              badge: activeRecruitingAnimals.length,
              badgeCls: 'bg-korean-100 text-korean-700',
            },
            {
              key: 'schedule',
              label: '일정 · 알림',
              badge: dueTasksCount,
              badgeCls: dueTasksCount > 0 ? 'bg-red-100 text-red-700' : 'bg-gray-200 text-gray-600',
            },
            {
              key: 'consult',
              label: '상담 기록',
              badge: notes.length,
              badgeCls: 'bg-blue-100 text-blue-700',
            },
            {
              key: 'form-config',
              label: '신청서 질문 관리',
              badge: null,
              badgeCls: '',
            },
          ] as const
        ).map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`px-3 sm:px-4 py-2.5 sm:py-2 rounded-lg text-xs sm:text-sm font-medium transition-all flex items-center justify-center gap-1.5 ${
                t.key === 'form-config' ? 'col-span-2 sm:col-span-1 ' : ''
              }${
                active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <span className="truncate">{t.label}</span>
              {t.badge !== null && (
                <span className={`text-[11px] font-semibold px-1.5 py-0.5 rounded-full ${t.badgeCls}`}>
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: 신청서 · 케이스 (Master-Detail on Desktop, Modal Detail on Mobile) ── */}
      {tab === 'applications' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Master List */}
          <div className="lg:col-span-5 xl:col-span-4 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden lg:sticky lg:top-6">
            <div className="p-4 border-b border-gray-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">
                  신청 목록 ({filteredApplications.length}건)
                </h2>
                {(appSearch || appTypeFilter || appStatusFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAppSearch('');
                      setAppTypeFilter('');
                      setAppStatusFilter('');
                    }}
                    className="text-xs text-korean-600 hover:underline"
                  >
                    필터 초기화
                  </button>
                )}
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={appSearch}
                  onChange={(e) => setAppSearch(e.target.value)}
                  placeholder="신청자, 동물, 연락처 검색..."
                  className={`${INPUT_CLS} pl-9`}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={appTypeFilter}
                  onChange={(e) => setAppTypeFilter(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="">전체 유형</option>
                  <option value="입양">입양</option>
                  <option value="임시보호">임시보호</option>
                  <option value="상담">상담</option>
                </select>
                <select
                  value={appStatusFilter}
                  onChange={(e) => setAppStatusFilter(e.target.value)}
                  className={INPUT_CLS}
                >
                  <option value="">전체 상태</option>
                  <option value="신규 접수">신규 접수</option>
                  <option value="전화상담 중">전화상담 중</option>
                  <option value="전화상담 완료">전화상담 완료</option>
                  <option value="부재중">부재중</option>
                  <option value="재연락 필요">재연락 필요</option>
                  <option value="내부 검토 중">내부 검토 중</option>
                  <option value="최종 승인">최종 승인</option>
                  <option value="인계 예정">인계 예정</option>
                  <option value="인계 완료">인계 완료</option>
                  <option value="보류">보류</option>
                  <option value="불가">불가</option>
                </select>
              </div>
            </div>

            {filteredApplications.length === 0 ? (
              <div className="py-12 text-center text-gray-400">
                <FileText className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm">조건에 맞는 신청서가 없습니다.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100 max-h-[65vh] overflow-y-auto">
                {filteredApplications.map((a) => {
                  const selected = activeAppId === a.id;
                  return (
                    <div
                      key={a.id}
                      onClick={() => handleSelectApplication(a.id)}
                      className={`p-4 cursor-pointer transition-colors flex items-start justify-between gap-2 ${
                        selected ? 'bg-korean-50/70' : 'hover:bg-gray-50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-sm text-gray-900">{a.person}</span>
                          <span className="text-[11px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-medium">
                            {a.type}
                          </span>
                          <StatusBadge status={a.status} />
                        </div>
                        <p className="text-xs text-gray-500 mt-1 truncate">
                          {animalName(a.animalId)} · {a.createdAt?.slice(0, 10)}
                          {a.phone ? ` · ${a.phone}` : ''}
                        </p>
                      </div>
                      {isAdmin && (
                        <button
                          type="button"
                          disabled={deletingAppId === a.id}
                          aria-label="신청서 삭제"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteApplication(a.id, a.person);
                          }}
                          className="p-2 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 flex-shrink-0 transition-colors disabled:opacity-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right Detail Panel (Desktop only; Mobile opens in Modal) */}
          <div className="hidden lg:block lg:col-span-7 xl:col-span-8">
            {activeApp ? (
              <ApplicationCasePanel
                application={activeApp}
                animalName={animalName(activeApp.animalId)}
                notes={notes}
                currentUserName={user?.name}
                canManagePortal={canManagePortal}
                onClose={() => setActiveAppId(null)}
                onRefresh={loadWorkspace}
              />
            ) : (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-24 text-center text-gray-400">
                <FileText className="w-12 h-12 mx-auto mb-3 opacity-25" />
                <p className="text-sm font-medium text-gray-500">
                  왼쪽 목록에서 신청서를 선택하면 5단계 심사 패널이 열립니다.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 2: 공개 프로필 (Card Grid + Modal Forms) ── */}
      {tab === 'animals' && (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 flex-wrap">
              {(
                [
                  { key: 'active', label: '모집 중', count: activeRecruitingAnimals.length },
                  {
                    key: '임시보호 중',
                    label: '임시보호 중',
                    count: animals.filter((a) => a.status === '임시보호 중').length,
                  },
                  {
                    key: '입양 완료',
                    label: '입양 완료',
                    count: animals.filter((a) => a.status === '입양 완료').length,
                  },
                  {
                    key: '비공개',
                    label: '비공개',
                    count: animals.filter((a) => a.status === '비공개').length,
                  },
                  { key: 'all', label: '전체', count: animals.length },
                ] as const
              ).map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setAnimalStatusFilter(f.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                    animalStatusFilter === f.key
                      ? 'bg-korean-600 text-white shadow-sm'
                      : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
                  }`}
                >
                  {f.label} ({f.count})
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-2 w-full sm:w-auto">
              <div className="relative w-full sm:w-52">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  value={animalSearch}
                  onChange={(e) => setAnimalSearch(e.target.value)}
                  placeholder="이름 검색..."
                  className={`${INPUT_CLS} pl-9`}
                />
              </div>
              {canManagePortal && (
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <Button
                    variant="outline"
                    onClick={() => setShowImportModal(true)}
                    className="flex-1 sm:flex-none min-h-[42px]"
                  >
                    <Download className="w-4 h-4" /> 보호소에서 가져오기
                  </Button>
                  <Button
                    onClick={() => setEditingAnimal({ ...EMPTY_ANIMAL })}
                    className="flex-1 sm:flex-none min-h-[42px]"
                  >
                    <Plus className="w-4 h-4" /> 새 동물 등록
                  </Button>
                </div>
              )}
            </div>
          </div>

          {/* Animal Cards Grid */}
          {filteredAnimals.length === 0 ? (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-14 text-center text-gray-400">
              <PawPrint className="w-10 h-10 mx-auto mb-2.5 opacity-30" />
              <p className="text-sm">해당 상태의 등록된 동물이 없습니다.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredAnimals.map((a) => {
                const isPublic = a.status !== '비공개';
                const isCopied = copiedAnimalId === a.id;
                return (
                  <div
                    key={a.id}
                    className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3 hover:border-gray-200 transition-colors"
                  >
                    <div className="flex items-center gap-3.5">
                      {a.photos?.[0] ? (
                        <img
                          src={a.photos[0]}
                          alt={a.name}
                          className="w-16 h-16 rounded-xl object-cover flex-shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-korean-50 text-korean-700 flex items-center justify-center font-bold text-sm flex-shrink-0">
                          {a.name.slice(0, 2)}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="font-bold text-gray-900 truncate">{a.name}</h3>
                        </div>
                        <p className="text-xs text-gray-500 mt-0.5 truncate">
                          {[a.species, a.sex, a.age, a.weight].filter(Boolean).join(' · ')}
                        </p>
                        <div className="mt-1.5">
                          <StatusBadge status={a.status} />
                        </div>
                      </div>
                    </div>
                    {(isPublic || canManagePortal) && (
                      <div className="flex items-center justify-end gap-1.5 pt-2.5 border-t border-gray-100 flex-wrap">
                        {isPublic && (
                          <button
                            type="button"
                            onClick={() => handleCopyAnimalLink(a.id, a.name)}
                            className={`inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-medium min-h-[34px] transition-colors ${
                              isCopied
                                ? 'border-green-200 bg-green-50 text-green-700'
                                : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" /> 복사됨
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" /> 링크 복사
                              </>
                            )}
                          </button>
                        )}
                        {canManagePortal && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setEditingAnimal({ ...EMPTY_ANIMAL, ...a, photos: a.photos || [] })
                              }
                              className="min-h-[34px]"
                            >
                              <Edit3 className="w-3.5 h-3.5" /> 수정
                            </Button>
                            {isAdmin && (
                              <button
                                type="button"
                                disabled={deletingAnimalId === a.id}
                                aria-label="프로필 삭제"
                                onClick={() => handleDeleteAnimal(a.id, a.name)}
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-xs font-medium text-red-600 hover:bg-red-50 min-h-[34px] disabled:opacity-50"
                              >
                                <Trash2 className="w-3.5 h-3.5" /> 삭제
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 3: 일정 · 알림 ── */}
      {tab === 'schedule' && (
        <ScheduleTab
          animals={animals}
          tasks={tasks}
          animalName={animalName}
          canManagePortal={canManagePortal}
          onOpenApplication={handleOpenApplicationFromSchedule}
          onRefresh={loadWorkspace}
        />
      )}

      {/* ── TAB 4: 상담 기록 ── */}
      {tab === 'consult' && (
        <ConsultTab
          animals={animals}
          notes={notes}
          animalName={animalName}
          canManagePortal={canManagePortal}
          onRefresh={loadWorkspace}
        />
      )}

      {/* ── TAB 5: 신청서 질문 관리 ── */}
      {tab === 'form-config' && <FormConfigTab canManagePortal={canManagePortal} />}

      {/* Mobile Case Detail Modal */}
      <Modal
        isOpen={mobileCaseOpen && Boolean(activeApp)}
        onClose={() => setMobileCaseOpen(false)}
        title={activeApp ? `${activeApp.person} · ${activeApp.type}` : '신청서 상세'}
        size="4xl"
      >
        {activeApp && (
          <ApplicationCasePanel
            application={activeApp}
            animalName={animalName(activeApp.animalId)}
            notes={notes}
            currentUserName={user?.name}
            canManagePortal={canManagePortal}
            onRefresh={loadWorkspace}
          />
        )}
      </Modal>

      {/* Create / Edit Animal Profile Modal */}
      <AnimalFormModal
        animal={editingAnimal}
        onClose={() => setEditingAnimal(null)}
        onSaved={loadWorkspace}
      />

      {/* Import from Shelter Dogs Modal */}
      <ImportDogModal
        isOpen={showImportModal}
        existingDogIds={existingDogIds}
        onClose={() => setShowImportModal(false)}
        onImported={loadWorkspace}
      />
    </div>
  );
}
