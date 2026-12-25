'use client';

import React, { useEffect, useState } from 'react';
import { dogsApi, sheltersApi } from '@/lib/api';
import { Dog, Shelter, UserRole } from '@/types';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import DogModal from '@/components/shelter/DogModal';
import DogForm from '@/components/shelter/DogForm';
import DogBulkForm from '@/components/shelter/DogBulkForm';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Badge from '@/components/ui/Badge';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { PawPrint, Plus, ListPlus, Search, ChevronLeft, ChevronRight, FileSpreadsheet, X, Trash2 } from 'lucide-react';
import { cn, getDogStatusText, getDogStatusColor, getGenderText, formatDate } from '@/lib/utils';
import { exportShelterRoster } from '@/lib/excel';
import { useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';

function getUploadsBase(): string {
  return '';
}
const STATUS_OPTIONS = [
  { value: '', label: '전체 상태' },
  { value: 'IN_SHELTER', label: '보호 중' },
  { value: 'HOSPITAL', label: '병원' },
  { value: 'TREATMENT', label: '치료 중' },
  { value: 'ADOPTED', label: '입양' },
  { value: 'QUARANTINE', label: '격리' },
  { value: 'FOSTER', label: '임시보호' },
  { value: 'DECEASED', label: '사망 기록' },
];

const statusBadgeColor: Record<string, 'green' | 'orange' | 'yellow' | 'purple' | 'red' | 'gray' | 'blue'> = {
  IN_SHELTER: 'green',
  HOSPITAL: 'orange',
  TREATMENT: 'yellow',
  ADOPTED: 'purple',
  QUARANTINE: 'red',
  RETURNED: 'gray',
  FOSTER: 'blue',
  DECEASED: 'gray',
};

export default function DogsPage() {
  const { user } = useAuth();
  const perms = usePermissions(['dog_view', 'dog_create', 'report_excel']);
  const searchParams = useSearchParams();
  const isStaff = user?.role === UserRole.STAFF;
  const isManager = user?.role === UserRole.SHELTER_MANAGER;
  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const canBulkAct = isAdmin || isManager;
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [shelterFilter, setShelterFilter] = useState('');
  const [selectedDogId, setSelectedDogId] = useState<string | null>(null);
  const [showDogModal, setShowDogModal] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [noChipFilter, setNoChipFilter] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [bulkTransferShelterId, setBulkTransferShelterId] = useState('');
  const [isBulkActing, setIsBulkActing] = useState(false);

  // QR kod ile gelen URL: /shelter/dogs?dog=xxx → modalı otomatik aç
  useEffect(() => {
    const dogParam = searchParams.get('dog');
    if (dogParam) {
      setSelectedDogId(dogParam);
      setShowDogModal(true);
    }
  }, [searchParams]);

  const limit = 20;

  const load = async () => {
    if (!perms.dog_view) {
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    try {
      const params: any = { page, limit };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (shelterFilter) params.shelterId = shelterFilter;
      if (noChipFilter) params.noRegistration = 'true';
      const data = await dogsApi.getAll(params);
      setDogs(data.dogs || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error(err);
      toast.error('강아지 목록을 불러오지 못했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!perms.dog_view) return;
    sheltersApi.getAll().then(setShelters).catch(console.error);
  }, [perms.dog_view]);

  useEffect(() => {
    if (!perms.dog_view) {
      setIsLoading(false);
      return;
    }
    load();
  }, [page, statusFilter, shelterFilter, noChipFilter, perms.dog_view]);

  useEffect(() => {
    if (!perms.dog_view) return;
    const timer = setTimeout(() => { setPage(1); load(); }, 400);
    return () => clearTimeout(timer);
  }, [search, perms.dog_view]);

  useEffect(() => {
    setSelectedIds([]);
  }, [page, search, statusFilter, shelterFilter, noChipFilter]);

  const handleDogClick = (dogId: string) => {
    setSelectedDogId(dogId);
    setShowDogModal(true);
  };

  const toggleSelect = (dogId: string) => {
    setSelectedIds(prev => prev.includes(dogId) ? prev.filter(x => x !== dogId) : [...prev, dogId]);
  };

  const handleBulkStatus = async () => {
    if (!bulkStatus || selectedIds.length === 0) return;
    setIsBulkActing(true);
    try {
      await dogsApi.bulkAction({ action: 'status', dogIds: selectedIds, status: bulkStatus });
      toast.success(`${selectedIds.length}마리 상태가 변경되었습니다.`);
      setSelectedIds([]);
      setBulkStatus('');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 상태 변경 실패');
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkTransfer = async () => {
    if (!bulkTransferShelterId || selectedIds.length === 0) return;
    setIsBulkActing(true);
    try {
      await dogsApi.bulkAction({ action: 'transfer', dogIds: selectedIds, newShelterId: bulkTransferShelterId });
      toast.success(`${selectedIds.length}마리가 이동되었습니다.`);
      setSelectedIds([]);
      setBulkTransferShelterId('');
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 이동 실패');
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    if (!confirm(`선택한 ${selectedIds.length}마리를 삭제하시겠습니까?`)) return;
    setIsBulkActing(true);
    try {
      await dogsApi.bulkAction({ action: 'delete', dogIds: selectedIds });
      toast.success(`${selectedIds.length}마리가 삭제되었습니다.`);
      setSelectedIds([]);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 삭제 실패');
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleExportRoster = async () => {
    try {
      const params: any = { limit: '5000', export: 'true' };
      if (statusFilter) params.status = statusFilter;
      if (shelterFilter) params.shelterId = shelterFilter;
      if (search) params.search = search;
      if (noChipFilter) params.noRegistration = 'true';
      const data = await dogsApi.getAll(params);
      const allDogs = data.dogs || [];
      const shelterName = shelterFilter
        ? (shelters.find((s: any) => s.id === shelterFilter)?.name || '보호소')
        : '전체';
      exportShelterRoster(allDogs, shelterName);
    } catch {
      toast.error('엑셀 내보내기 실패');
    }
  };

  const totalPages = Math.ceil(total / limit);

  if (user && !perms.dog_view) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 px-6 text-center space-y-2">
        <PawPrint className="w-12 h-12 mx-auto text-gray-300" />
        <h2 className="text-lg font-bold text-gray-900">접근 권한이 없습니다</h2>
        <p className="text-sm text-gray-500">강아지 목록을 조회할 권한이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-3">
        <div className="flex items-baseline gap-2 sm:block">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 whitespace-nowrap">
            {statusFilter === 'DECEASED' ? '사망 기록' : '강아지 관리'}
          </h1>
          <p className="text-gray-500 text-xs sm:text-sm sm:mt-0.5 whitespace-nowrap">총 {total}마리</p>
        </div>
        <div className="grid grid-cols-3 sm:flex gap-1.5 sm:gap-2">
          {perms.dog_create && (
            <>
              <Button variant="outline" size="sm" className="justify-center px-2 sm:px-3 py-2" onClick={() => setShowBulkModal(true)}>
                <ListPlus className="w-4 h-4 flex-shrink-0" />
                <span className="sm:hidden">일괄 추가</span>
                <span className="hidden sm:inline">목록 일괄 추가</span>
              </Button>
              <Button size="sm" className="justify-center px-2 sm:px-3 py-2" onClick={() => setShowAddModal(true)}>
                <Plus className="w-4 h-4 flex-shrink-0" />
                <span className="sm:hidden">등록</span>
                <span className="hidden sm:inline">강아지 등록</span>
              </Button>
            </>
          )}
          {perms.report_excel && (
            <Button variant="outline" size="sm" className="justify-center px-2 sm:px-3 py-2" onClick={handleExportRoster}>
              <FileSpreadsheet className="w-4 h-4 flex-shrink-0" />
              <span className="sm:hidden">엑셀</span>
              <span className="hidden sm:inline">명단 엑셀</span>
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2.5 sm:gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="w-full border border-gray-300 rounded-xl pl-10 pr-9 py-2.5 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
            placeholder="이름, 품종, 등록번호 검색..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
              aria-label="검색어 지우기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 sm:flex gap-2.5 sm:gap-3">
          <select
            className="border border-gray-300 rounded-xl px-3 py-2.5 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
          >
            {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
          </select>
          {!isStaff && !isManager && (
            <select
              className="border border-gray-300 rounded-xl px-3 py-2.5 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={shelterFilter}
              onChange={e => { setShelterFilter(e.target.value); setPage(1); }}
            >
              <option value="">전체 보호소</option>
              {shelters.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          )}
          <label className="col-span-2 sm:col-span-1 flex items-center justify-center sm:justify-start gap-2 text-sm text-gray-600 cursor-pointer px-3 py-2.5 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 select-none">
            <input
              type="checkbox"
              checked={noChipFilter}
              onChange={e => { setNoChipFilter(e.target.checked); setPage(1); }}
              className="w-4 h-4 accent-korean-500"
            />
            칩 없음
          </label>
          {(search || statusFilter || shelterFilter || noChipFilter) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-2 sm:col-span-1 justify-center"
              onClick={() => { setSearch(''); setStatusFilter(''); setShelterFilter(''); setNoChipFilter(false); setPage(1); }}
            >
              필터 초기화
            </Button>
          )}
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && canBulkAct && (
        <div className="bg-korean-50 border border-korean-200 rounded-2xl p-3 flex flex-wrap items-center gap-2.5">
          <span className="text-sm font-semibold text-korean-800">{selectedIds.length}마리 선택됨</span>
          <div className="flex items-center gap-1.5">
            <select
              value={bulkStatus}
              onChange={e => setBulkStatus(e.target.value)}
              className="border border-korean-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
            >
              <option value="">상태 변경...</option>
              <option value="IN_SHELTER">보호 중</option>
              <option value="HOSPITAL">병원</option>
              <option value="TREATMENT">치료 중</option>
              <option value="QUARANTINE">격리</option>
              <option value="FOSTER">임시보호</option>
            </select>
            <Button size="sm" loading={isBulkActing} disabled={!bulkStatus} onClick={handleBulkStatus}>
              적용
            </Button>
          </div>
          {isAdmin && shelters.length > 1 && (
            <div className="flex items-center gap-1.5">
              <select
                value={bulkTransferShelterId}
                onChange={e => setBulkTransferShelterId(e.target.value)}
                className="border border-blue-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
              >
                <option value="">보호소 이동...</option>
                {shelters.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
              <Button size="sm" variant="outline" loading={isBulkActing} disabled={!bulkTransferShelterId} onClick={handleBulkTransfer}>
                이동
              </Button>
            </div>
          )}
          {isAdmin && (
            <Button variant="danger" size="sm" loading={isBulkActing} onClick={handleBulkDelete}>
              <Trash2 className="w-3.5 h-3.5" />
              삭제
            </Button>
          )}
          <Button variant="ghost" size="sm" className="ml-auto" onClick={() => setSelectedIds([])}>
            선택 해제
          </Button>
        </div>
      )}

      {/* Deceased notice banner */}
      {statusFilter === 'DECEASED' && (
        <div className="flex items-center gap-2 bg-gray-100 border border-gray-300 rounded-xl px-4 py-2.5 text-sm text-gray-600">
          <span className="text-base">🪦</span>
          사망 처리된 개체 기록입니다. 정보는 조회만 가능합니다.
        </div>
      )}

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <LoadingSpinner size="lg" text="로딩 중..." />
          </div>
        ) : dogs.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <PawPrint className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>강아지 데이터가 없습니다.</p>
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {dogs.map(dog => {
                const photoUrl = dog.photo
                  ? (dog.photo.startsWith('http') ? dog.photo : `${getUploadsBase()}${dog.photo}`)
                  : null;
                return (
                  <div
                    key={dog.id}
                    onClick={() => handleDogClick(dog.id)}
                    className="p-3.5 flex items-center gap-3 active:bg-gray-50 cursor-pointer"
                  >
                    {canBulkAct && (
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(dog.id)}
                        onClick={e => e.stopPropagation()}
                        onChange={() => toggleSelect(dog.id)}
                        className="w-4 h-4 accent-korean-600 flex-shrink-0"
                      />
                    )}
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-gray-100 flex items-center justify-center flex-shrink-0">
                      {photoUrl ? (
                        <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover object-center" />
                      ) : (
                        <PawPrint className="w-5 h-5 text-gray-300" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-gray-900 truncate">{dog.name}</p>
                        <Badge color={statusBadgeColor[dog.status] || 'gray'} dot>
                          {getDogStatusText(dog.status)}
                        </Badge>
                      </div>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">
                        {dog.breed || '품종 미상'} · {getGenderText(dog.gender)} · {dog.age != null ? `${dog.age}살` : '-'}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1">
                        <span className="truncate">{dog.shelter?.name || '-'}</span>
                        <span className="flex-shrink-0 ml-2">{formatDate(dog.arrivalDate)}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table (>= md) */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    {canBulkAct && (
                      <th className="px-4 py-3 w-10">
                        <input
                          type="checkbox"
                          checked={dogs.length > 0 && dogs.every(d => selectedIds.includes(d.id))}
                          onChange={e => setSelectedIds(e.target.checked ? dogs.map(d => d.id) : [])}
                          className="w-4 h-4 accent-korean-600"
                        />
                      </th>
                    )}
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 w-14">사진</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이름</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">품종</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">성별/나이</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입소일</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {dogs.map(dog => {
                    const photoUrl = dog.photo
                      ? (dog.photo.startsWith('http') ? dog.photo : `${getUploadsBase()}${dog.photo}`)
                      : null;
                    return (
                      <tr
                        key={dog.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => handleDogClick(dog.id)}
                      >
                        {canBulkAct && (
                          <td className="px-4 py-3 align-middle" onClick={e => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              checked={selectedIds.includes(dog.id)}
                              onChange={() => toggleSelect(dog.id)}
                              className="w-4 h-4 accent-korean-600"
                            />
                          </td>
                        )}
                        <td className="px-5 py-3 align-middle">
                          <div className="w-9 h-9 rounded-full overflow-hidden bg-gray-100 flex items-center justify-center mx-auto">
                            {photoUrl ? (
                              <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover object-center" />
                            ) : (
                              <PawPrint className="w-4 h-4 text-gray-300" />
                            )}
                          </div>
                        </td>
                        <td className="px-5 py-3 align-middle text-sm font-semibold text-gray-900">{dog.name}</td>
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">{dog.breed || '-'}</td>
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">
                          {getGenderText(dog.gender)} · {dog.age != null ? `${dog.age}살` : '-'}
                        </td>
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">{dog.shelter?.name || '-'}</td>
                        <td className="px-5 py-3 align-middle">
                          <Badge color={statusBadgeColor[dog.status] || 'gray'} dot>
                            {getDogStatusText(dog.status)}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 align-middle text-xs text-gray-400">{formatDate(dog.arrivalDate)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-gray-100">
                <p className="text-xs text-gray-500">
                  {(page - 1) * limit + 1}-{Math.min(page * limit, total)} / {total}마리
                </p>
                <div className="flex gap-2">
                  <button
                    disabled={page === 1}
                    onClick={() => setPage(p => p - 1)}
                    className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-3 py-1 text-sm font-medium">{page}/{totalPages}</span>
                  <button
                    disabled={page === totalPages}
                    onClick={() => setPage(p => p + 1)}
                    className="p-1.5 rounded-lg border border-gray-200 disabled:opacity-40 hover:bg-gray-50"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {/* Dog Detail Modal */}
      <DogModal
        dogId={selectedDogId}
        isOpen={showDogModal}
        onClose={() => { setShowDogModal(false); setSelectedDogId(null); }}
        onUpdate={load}
      />

      {/* Add Dog Modal */}
      <Modal isOpen={showAddModal} onClose={() => setShowAddModal(false)} title="강아지 새 등록" size="2xl">
        <DogForm
          onSuccess={() => { setShowAddModal(false); load(); }}
          onCancel={() => setShowAddModal(false)}
          defaultShelterId={shelterFilter || ((isManager || isStaff) ? user?.shelterId || undefined : undefined)}
        />
      </Modal>

      {/* Bulk Add Dogs Modal */}
      <Modal isOpen={showBulkModal} onClose={() => setShowBulkModal(false)} title="강아지 목록 일괄 등록" size="4xl">
        <DogBulkForm
          defaultShelterId={shelterFilter || ((isManager || isStaff) ? user?.shelterId || undefined : undefined)}
          onSuccess={() => { setShowBulkModal(false); load(); }}
          onCancel={() => setShowBulkModal(false)}
        />
      </Modal>
    </div>
  );
}
