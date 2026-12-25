'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { sheltersApi, dogsApi, uploadApi } from '@/lib/api';
import { Shelter, Dog, UserRole } from '@/types';
import DogModal from '@/components/shelter/DogModal';
import DogForm from '@/components/shelter/DogForm';
import DogBulkForm from '@/components/shelter/DogBulkForm';
import ShelterMedicationBanner from '@/components/shelter/ShelterMedicationBanner';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import {
  Building2, MapPin, Users, PawPrint, Plus, ListPlus,
  Search, ChevronLeft, ChevronRight, FileSpreadsheet, Zap, Camera, X, Trash2,
} from 'lucide-react';
import { getDogStatusText, getGenderText, formatDate } from '@/lib/utils';
import { exportShelterRoster } from '@/lib/excel';
import toast from 'react-hot-toast';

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

export default function ShelterDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const perms = usePermissions(['dog_create', 'report_excel', 'shelter_medication_manage']);

  const [shelter, setShelter] = useState<Shelter | null>(null);
  const [isLoadingShelter, setIsLoadingShelter] = useState(true);

  // Dogs list state
  const [dogs, setDogs] = useState<Dog[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [isLoadingDogs, setIsLoadingDogs] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [noChipFilter, setNoChipFilter] = useState(false);

  // Status summary counts
  const [statusCounts, setStatusCounts] = useState({ inShelter: 0, hospital: 0, adopted: 0 });

  // Modals
  const [selectedDogId, setSelectedDogId] = useState<string | null>(null);
  const [showDogModal, setShowDogModal] = useState(false);
  const [showAddDogModal, setShowAddDogModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);

  // Quick inline add state
  const [quickName, setQuickName] = useState('');
  const [quickBreed, setQuickBreed] = useState('');
  const [quickGender, setQuickGender] = useState<'MALE' | 'FEMALE'>('MALE');
  const [quickAge, setQuickAge] = useState('');
  const [quickPhoto, setQuickPhoto] = useState('');
  const [isUploadingQuickPhoto, setIsUploadingQuickPhoto] = useState(false);
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  // Bulk selection state
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState('');
  const [isBulkActing, setIsBulkActing] = useState(false);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const canCreateDog = perms.dog_create;
  const canBulkAct = isAdmin || user?.role === UserRole.SHELTER_MANAGER;

  const limit = 20;

  const loadShelter = useCallback(async () => {
    try {
      const data = await sheltersApi.getById(id);
      setShelter(data);
    } catch {
      toast.error('보호소 정보를 불러오는데 실패했습니다.');
    } finally {
      setIsLoadingShelter(false);
    }
  }, [id]);

  const loadSummaryCounts = useCallback(async () => {
    try {
      const [inRes, hospRes, adoptRes] = await Promise.all([
        dogsApi.getAll({ shelterId: id, status: 'IN_SHELTER', limit: 1 }),
        dogsApi.getAll({ shelterId: id, status: 'HOSPITAL', limit: 1 }),
        dogsApi.getAll({ shelterId: id, status: 'ADOPTED', limit: 1 }),
      ]);
      setStatusCounts({
        inShelter: inRes.total || 0,
        hospital: hospRes.total || 0,
        adopted: adoptRes.total || 0,
      });
    } catch {
      // ignore summary errors
    }
  }, [id]);

  const loadDogs = useCallback(async () => {
    setIsLoadingDogs(true);
    try {
      const params: any = { shelterId: id, page, limit };
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      if (noChipFilter) params.noRegistration = 'true';
      const data = await dogsApi.getAll(params);
      setDogs(data.dogs || []);
      setTotal(data.total || 0);
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoadingDogs(false);
    }
  }, [id, page, search, statusFilter, noChipFilter]);

  useEffect(() => {
    loadShelter();
    loadSummaryCounts();
  }, [loadShelter, loadSummaryCounts]);

  useEffect(() => {
    loadDogs();
  }, [page, statusFilter, noChipFilter, id]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      loadDogs();
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    setSelectedIds([]);
  }, [page, search, statusFilter, noChipFilter, id]);

  const handleRefreshAll = () => {
    loadShelter();
    loadDogs();
    loadSummaryCounts();
  };

  const handleQuickPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploadingQuickPhoto(true);
    try {
      const res = await uploadApi.uploadImage(file);
      setQuickPhoto(res.url);
      toast.success('사진 첨부 완료');
    } catch {
      toast.error('사진 업로드 실패');
    } finally {
      setIsUploadingQuickPhoto(false);
      e.target.value = '';
    }
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) {
      toast.error('강아지 이름을 입력하세요.');
      return;
    }
    setIsQuickAdding(true);
    try {
      await dogsApi.create({
        name: quickName.trim(),
        breed: quickBreed.trim() || undefined,
        gender: quickGender,
        age: quickAge ? parseInt(quickAge, 10) : undefined,
        photo: quickPhoto || undefined,
        shelterId: id,
        status: 'IN_SHELTER',
      });
      toast.success(`"${quickName.trim()}" 등록 완료`);
      setQuickName('');
      setQuickBreed('');
      setQuickAge('');
      setQuickPhoto('');
      handleRefreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '빠른 등록에 실패했습니다.');
    } finally {
      setIsQuickAdding(false);
    }
  };

  const toggleSelect = (dogId: string) => {
    setSelectedIds(prev => prev.includes(dogId) ? prev.filter(x => x !== dogId) : [...prev, dogId]);
  };

  const handleBulkStatusApply = async () => {
    if (!bulkStatus || selectedIds.length === 0) return;
    setIsBulkActing(true);
    try {
      await dogsApi.bulkAction({ action: 'status', dogIds: selectedIds, status: bulkStatus });
      toast.success(`${selectedIds.length}마리 상태가 변경되었습니다.`);
      setSelectedIds([]);
      setBulkStatus('');
      handleRefreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 상태 변경 실패');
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
      handleRefreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '일괄 삭제 실패');
    } finally {
      setIsBulkActing(false);
    }
  };

  const handleExportRoster = async () => {
    try {
      const params: any = { shelterId: id, limit: '5000', export: 'true' };
      if (statusFilter) params.status = statusFilter;
      if (search) params.search = search;
      if (noChipFilter) params.noRegistration = 'true';
      const data = await dogsApi.getAll(params);
      exportShelterRoster(data.dogs || [], shelter?.name || '보호소');
    } catch {
      toast.error('엑셀 내보내기 실패');
    }
  };

  if (isLoadingShelter) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" text="로딩 중..." />
      </div>
    );
  }

  if (!shelter) {
    return <div className="text-center py-20 text-gray-400">보호소를 찾을 수 없습니다.</div>;
  }

  const totalPages = Math.ceil(total / limit);

  return (
    <div className="space-y-5">
      {/* Shelter Info Header */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-korean-100 rounded-2xl flex items-center justify-center flex-shrink-0">
              <Building2 className="w-6 h-6 sm:w-7 sm:h-7 text-korean-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 truncate">{shelter.name}</h1>
              {shelter.address && (
                <p className="text-gray-500 text-xs sm:text-sm flex items-center gap-1 mt-0.5 truncate">
                  <MapPin className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="truncate">{shelter.address}</span>
                </p>
              )}
              {shelter.manager && (
                <p className="text-xs text-gray-400 flex items-center gap-1 mt-1 sm:hidden">
                  <Users className="w-3 h-3" />담당자: {shelter.manager.name}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            {shelter.manager && (
              <div className="hidden sm:flex items-center gap-2 bg-gray-50 rounded-xl px-3 py-2">
                <Users className="w-4 h-4 text-gray-400" />
                <span className="text-sm text-gray-600">담당자: {shelter.manager.name}</span>
              </div>
            )}
            <div className="grid grid-cols-2 sm:flex gap-2">
              {canCreateDog && (
                <>
                  <Button variant="outline" size="sm" className="justify-center py-2.5 sm:py-2" onClick={() => setShowBulkModal(true)}>
                    <ListPlus className="w-4 h-4" />
                    목록 일괄 추가
                  </Button>
                  <Button size="sm" className="justify-center py-2.5 sm:py-2" onClick={() => setShowAddDogModal(true)}>
                    <Plus className="w-4 h-4" />
                    강아지 추가
                  </Button>
                </>
              )}
              {perms.report_excel && (
                <Button variant="outline" size="sm" className="col-span-2 sm:col-span-1 justify-center py-2.5 sm:py-2" onClick={handleExportRoster}>
                  <FileSpreadsheet className="w-4 h-4" />
                  명단 엑셀
                </Button>
              )}
            </div>
          </div>
        </div>

        {/* Dog Summary Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3 mt-4 sm:mt-5">
          <div className="bg-gray-50 rounded-xl p-2.5 sm:p-3 text-center">
            <p className="text-xl sm:text-2xl font-bold text-gray-900">{shelter._count?.dogs || 0}</p>
            <p className="text-xs text-gray-500 mt-0.5">전체 강아지</p>
          </div>
          <div className="bg-green-50 rounded-xl p-2.5 sm:p-3 text-center">
            <p className="text-xl sm:text-2xl font-bold text-green-700">{statusCounts.inShelter}</p>
            <p className="text-xs text-green-600 mt-0.5">보호 중</p>
          </div>
          <div className="bg-orange-50 rounded-xl p-2.5 sm:p-3 text-center">
            <p className="text-xl sm:text-2xl font-bold text-orange-700">{statusCounts.hospital}</p>
            <p className="text-xs text-orange-600 mt-0.5">병원</p>
          </div>
          <div className="bg-purple-50 rounded-xl p-2.5 sm:p-3 text-center">
            <p className="text-xl sm:text-2xl font-bold text-purple-700">{statusCounts.adopted}</p>
            <p className="text-xs text-purple-600 mt-0.5">입양 완료</p>
          </div>
        </div>
      </div>

      {/* Shelter Monthly & Yearly Medication Schedule Banner */}
      <ShelterMedicationBanner
        shelterId={id}
        shelterName={shelter.name}
        canManage={Boolean(perms.shelter_medication_manage) || user?.role === UserRole.SUPER_ADMIN}
      />

      {/* Inline Quick Add Bar */}
      {canCreateDog && (
        <form
          onSubmit={handleQuickAdd}
          className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3.5 sm:p-4 space-y-2.5 sm:space-y-0 sm:flex sm:flex-wrap sm:items-center sm:gap-2.5"
        >
          <div className="flex items-center gap-1.5 text-sm font-semibold text-korean-700 sm:mr-1">
            <Zap className="w-4 h-4 text-korean-600" />
            빠른 추가
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-1 gap-2">
            <input
              type="text"
              placeholder="강아지 이름 *"
              value={quickName}
              onChange={e => setQuickName(e.target.value)}
              className="col-span-2 sm:flex-1 sm:min-w-[140px] border border-gray-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            />
            <input
              type="text"
              placeholder="품종 (선택)"
              value={quickBreed}
              onChange={e => setQuickBreed(e.target.value)}
              className="col-span-2 sm:w-36 border border-gray-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            />
            <select
              value={quickGender}
              onChange={e => setQuickGender(e.target.value as 'MALE' | 'FEMALE')}
              className="border border-gray-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
            >
              <option value="MALE">수컷</option>
              <option value="FEMALE">암컷</option>
            </select>
            <input
              type="number"
              min="0"
              placeholder="나이"
              value={quickAge}
              onChange={e => setQuickAge(e.target.value)}
              className="sm:w-20 border border-gray-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
            />
            <label
              className="col-span-2 sm:col-span-1 flex items-center justify-center gap-1.5 border border-gray-300 rounded-xl px-3 py-2.5 sm:py-2 text-sm text-gray-600 hover:bg-gray-50 cursor-pointer select-none"
              title="사진 촬영 또는 선택"
            >
              {quickPhoto ? (
                <img src={quickPhoto} alt="미리보기" className="w-5 h-5 rounded object-cover" />
              ) : (
                <Camera className="w-4 h-4 text-gray-500" />
              )}
              <span>{isUploadingQuickPhoto ? '업로드...' : quickPhoto ? '사진 변경' : '사진'}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleQuickPhotoUpload}
                className="hidden"
              />
            </label>
            <Button type="submit" size="sm" loading={isQuickAdding} disabled={!quickName.trim()} className="col-span-2 sm:col-span-1 justify-center py-2.5 sm:py-2">
              <Plus className="w-4 h-4" />
              추가
            </Button>
          </div>
        </form>
      )}

      {/* Search & Filter Bar */}
      <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
        <div className="relative flex-1">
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
            {STATUS_OPTIONS.map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
          <label className="flex items-center justify-center sm:justify-start gap-2 text-sm text-gray-600 cursor-pointer px-3 py-2.5 bg-white border border-gray-300 rounded-xl hover:bg-gray-50 select-none">
            <input
              type="checkbox"
              checked={noChipFilter}
              onChange={e => { setNoChipFilter(e.target.checked); setPage(1); }}
              className="w-4 h-4 accent-korean-500"
            />
            칩 없음
          </label>
          {(search || statusFilter || noChipFilter) && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="col-span-2 sm:col-span-1 justify-center"
              onClick={() => { setSearch(''); setStatusFilter(''); setNoChipFilter(false); setPage(1); }}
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
          <select
            value={bulkStatus}
            onChange={e => setBulkStatus(e.target.value)}
            className="border border-korean-300 rounded-lg px-2.5 py-1.5 text-sm bg-white"
          >
            <option value="">상태 일괄 변경...</option>
            <option value="IN_SHELTER">보호 중</option>
            <option value="HOSPITAL">병원</option>
            <option value="TREATMENT">치료 중</option>
            <option value="QUARANTINE">격리</option>
            <option value="FOSTER">임시보호</option>
          </select>
          <Button size="sm" loading={isBulkActing} disabled={!bulkStatus} onClick={handleBulkStatusApply}>
            적용
          </Button>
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

      {/* Dogs List Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoadingDogs ? (
          <div className="flex items-center justify-center py-16">
            <LoadingSpinner size="lg" text="로딩 중..." />
          </div>
        ) : dogs.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <PawPrint className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>등록된 강아지가 없습니다.</p>
            {canCreateDog && (
              <div className="flex justify-center gap-2 mt-4">
                <Button variant="outline" size="sm" onClick={() => setShowBulkModal(true)}>
                  <ListPlus className="w-4 h-4" />
                  목록 일괄 추가
                </Button>
                <Button size="sm" onClick={() => setShowAddDogModal(true)}>
                  <Plus className="w-4 h-4" />
                  강아지 추가
                </Button>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card List (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {dogs.map(dog => {
                const photoUrl = dog.photo ? dog.photo : null;
                return (
                  <div
                    key={dog.id}
                    onClick={() => { setSelectedDogId(dog.id); setShowDogModal(true); }}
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
                        {dog.weight ? ` · ${dog.weight}kg` : ''}
                      </p>
                      <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1">
                        <span className="font-mono truncate">{dog.registrationNumber || '칩 없음'}</span>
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
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">체중</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">등록번호</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입소일</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {dogs.map(dog => {
                    const photoUrl = dog.photo
                      ? (dog.photo.startsWith('http') ? dog.photo : dog.photo)
                      : null;
                    return (
                      <tr
                        key={dog.id}
                        className="hover:bg-gray-50 cursor-pointer transition-colors"
                        onClick={() => { setSelectedDogId(dog.id); setShowDogModal(true); }}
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
                        <td className="px-5 py-3 align-middle text-sm text-gray-500">
                          {dog.weight ? `${dog.weight}kg` : '-'}
                        </td>
                        <td className="px-5 py-3 align-middle text-xs text-gray-500 font-mono">
                          {dog.registrationNumber || '-'}
                        </td>
                        <td className="px-5 py-3 align-middle">
                          <Badge color={statusBadgeColor[dog.status] || 'gray'} dot>
                            {getDogStatusText(dog.status)}
                          </Badge>
                        </td>
                        <td className="px-5 py-3 align-middle text-xs text-gray-400">
                          {formatDate(dog.arrivalDate)}
                        </td>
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
        onUpdate={handleRefreshAll}
      />

      {/* Single Add Dog Modal */}
      <Modal
        isOpen={showAddDogModal}
        onClose={() => setShowAddDogModal(false)}
        title="강아지 새 등록"
        size="2xl"
      >
        <DogForm
          onSuccess={() => { setShowAddDogModal(false); handleRefreshAll(); }}
          onCancel={() => setShowAddDogModal(false)}
          defaultShelterId={shelter.id}
        />
      </Modal>

      {/* Bulk Add Dogs Modal */}
      <Modal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        title={`${shelter.name} — 강아지 목록 일괄 등록`}
        size="4xl"
      >
        <DogBulkForm
          defaultShelterId={shelter.id}
          onSuccess={() => { setShowBulkModal(false); handleRefreshAll(); }}
          onCancel={() => setShowBulkModal(false)}
        />
      </Modal>
    </div>
  );
}
