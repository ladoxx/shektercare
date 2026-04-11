'use client';

import React, { useEffect, useState } from 'react';
import { dogsApi, sheltersApi } from '@/lib/api';
import { Dog, Shelter, UserRole } from '@/types';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import DogModal from '@/components/shelter/DogModal';
import DogForm from '@/components/shelter/DogForm';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Badge from '@/components/ui/Badge';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { PawPrint, Plus, Search, Filter, ChevronLeft, ChevronRight, FileSpreadsheet } from 'lucide-react';
import { cn, getDogStatusText, getDogStatusColor, getGenderText, formatDate } from '@/lib/utils';
import { exportShelterRoster } from '@/lib/excel';
import { useSearchParams } from 'next/navigation';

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
  const perms = usePermissions(['dog_create', 'report_excel']);
  const searchParams = useSearchParams();
  const isStaff = user?.role === UserRole.STAFF;
  const isManager = user?.role === UserRole.SHELTER_MANAGER;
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
  const [noChipFilter, setNoChipFilter] = useState(false);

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
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    sheltersApi.getAll().then(setShelters).catch(console.error);
  }, []);

  useEffect(() => {
    load();
  }, [page, statusFilter, shelterFilter, noChipFilter]);

  useEffect(() => {
    const timer = setTimeout(() => { setPage(1); load(); }, 400);
    return () => clearTimeout(timer);
  }, [search]);

  const handleDogClick = (dogId: string) => {
    setSelectedDogId(dogId);
    setShowDogModal(true);
  };

  const handleExportRoster = async () => {
    try {
      const params: any = { limit: '9999' };
      if (statusFilter) params.status = statusFilter;
      if (shelterFilter) params.shelterId = shelterFilter;
      const data = await dogsApi.getAll(params);
      const allDogs = data.dogs || [];
      const shelterName = shelterFilter
        ? (shelters.find((s: any) => s.id === shelterFilter)?.name || '보호소')
        : '전체';
      exportShelterRoster(allDogs, shelterName);
    } catch {
      alert('엑셀 내보내기 실패');
    }
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            {statusFilter === 'DECEASED' ? '사망 기록' : '강아지 관리'}
          </h1>
          <p className="text-gray-500 text-sm mt-1">총 {total}마리</p>
        </div>
        <div className="flex gap-2">
          {perms.report_excel && (
            <Button variant="outline" onClick={handleExportRoster}>
              <FileSpreadsheet className="w-4 h-4" />
              명단 엑셀
            </Button>
          )}
          {perms.dog_create && (
            <Button onClick={() => setShowAddModal(true)}>
              <Plus className="w-4 h-4" />
              강아지 등록
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            className="w-full border border-gray-300 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            placeholder="이름, 품종, 등록번호 검색..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <select
          className="border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); setPage(1); }}
        >
          {STATUS_OPTIONS.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
        {!isStaff && !isManager && (
          <select
            className="border border-gray-300 rounded-xl px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            value={shelterFilter}
            onChange={e => { setShelterFilter(e.target.value); setPage(1); }}
          >
            <option value="">전체 보호소</option>
            {shelters.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer px-3 py-2.5 border border-gray-300 rounded-xl hover:bg-gray-50 select-none">
          <input
            type="checkbox"
            checked={noChipFilter}
            onChange={e => { setNoChipFilter(e.target.checked); setPage(1); }}
            className="w-4 h-4 accent-korean-500"
          />
          칩 없음
        </label>
      </div>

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
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500 w-14">사진</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이름</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">품종</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">성별/나이</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">위치</th>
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
                          {getGenderText(dog.gender)} · {dog.age ? `${dog.age}살` : '-'}
                        </td>
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">{dog.shelter?.name || '-'}</td>
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">
                          {dog.section?.name || '-'}
                          {dog.cage ? ` · ${dog.cage.number}번` : ''}
                        </td>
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
        />
      </Modal>
    </div>
  );
}
