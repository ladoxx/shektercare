'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { dogsApi, sheltersApi, fosterApi, sectionsApi, cagesApi, adoptPortalApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import { UserRole } from '@/types';
import {
  HandHeart, Search, RefreshCw, Heart, CheckCircle, XCircle,
  Building2, Home, FileText, Upload, Trash2, Download, Printer,
  ExternalLink, Plus, X, Eye, Globe, Check,
} from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import DogModal from '@/components/shelter/DogModal';
import { ADOPT_STATUSES } from '@/lib/adoptConfig';
import toast from 'react-hot-toast';

type TabType = 'available' | 'eligible' | 'foster' | 'adopted';

function safeParseDocs(raw?: string | null): any[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function AdoptionPage() {
  const { user } = useAuth();
  const perms = usePermissions(['adoption_view', 'adoption_start', 'adopt_portal_view', 'adopt_portal_manage']);
  const isAdminOrAbove = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const canManageFoster =
    user?.role === UserRole.SUPER_ADMIN ||
    user?.role === UserRole.SHELTER_ADMIN ||
    user?.role === UserRole.SHELTER_MANAGER ||
    user?.role === UserRole.ADOPTION_TEAM;
  const canUsePortal = perms.adopt_portal_manage;
  const canViewPortal = perms.adopt_portal_view || perms.adopt_portal_manage;
  const [dogs, setDogs] = useState<any[]>([]);
  const [portalByDogId, setPortalByDogId] = useState<Record<string, any>>({});
  const [importingDogId, setImportingDogId] = useState<string | null>(null);
  const [updatingPortalId, setUpdatingPortalId] = useState<string | null>(null);
  const [eligibleDogs, setEligibleDogs] = useState<any[]>([]);
  const [fosterDogs, setFosterDogs] = useState<any[]>([]);
  const [adoptedDogs, setAdoptedDogs] = useState<any[]>([]);
  const [shelters, setShelters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<TabType>('available');
  const [search, setSearch] = useState('');
  const [filterShelterId, setFilterShelterId] = useState('');

  // Dog modal
  const [selectedDog, setSelectedDog] = useState<any>(null);

  // Adopt modal
  const [adoptModal, setAdoptModal] = useState<any>(null);
  const [adopterName, setAdopterName] = useState('');
  const [adopterContact, setAdopterContact] = useState('');
  const [adopterNotes, setAdopterNotes] = useState('');
  const [adopting, setAdopting] = useState(false);

  // Foster modal
  const [fosterModal, setFosterModal] = useState<any>(null);
  const [fosterName, setFosterName] = useState('');
  const [fosterContact, setFosterContact] = useState('');
  const [fosterAddress, setFosterAddress] = useState('');
  const [fosterNotes, setFosterNotes] = useState('');
  const [fostering, setFostering] = useState(false);

  // Foster detail modal (documents)
  const [fosterDetailModal, setFosterDetailModal] = useState<any>(null);
  const [fosterRecords, setFosterRecords] = useState<any[]>([]);
  const [docName, setDocName] = useState('');
  const [docUploading, setDocUploading] = useState(false);

  // Return to shelter modal (used for both foster end and unadopt)
  const [returnModal, setReturnModal] = useState<{ type: 'foster'; record: any } | { type: 'unadopt'; dog: any } | null>(null);
  const [returnSections, setReturnSections] = useState<any[]>([]);
  const [returnCages, setReturnCages] = useState<any[]>([]);
  const [returnSectionId, setReturnSectionId] = useState('');
  const [returnCageId, setReturnCageId] = useState('');
  const [returning, setReturning] = useState(false);

  // Unadopt/end foster
  const [processing, setProcessing] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!perms.adoption_view) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params: any = { limit: '200' };
      if (filterShelterId) params.shelterId = filterShelterId;

      const [availRes, eligibleRes, fosterRes, adoptedRes, fosterRecordsRes, portalRes] = await Promise.all([
        dogsApi.getAll({ ...params, status: 'IN_SHELTER' }),
        dogsApi.getAll({ ...params, status: 'IN_SHELTER', fosterEligible: 'true' }),
        dogsApi.getAll({ ...params, status: 'FOSTER' }),
        dogsApi.getAll({ ...params, status: 'ADOPTED' }),
        fosterApi.getAll({ status: 'ACTIVE', ...(filterShelterId ? { shelterId: filterShelterId } : {}) }),
        canViewPortal ? adoptPortalApi.getWorkspace().catch(() => null) : Promise.resolve(null),
      ]);
      setDogs(availRes.dogs || []);
      setEligibleDogs(eligibleRes.dogs || []);
      setFosterDogs(fosterRes.dogs || []);
      setAdoptedDogs(adoptedRes.dogs || []);
      setFosterRecords(fosterRecordsRes.records || []);
      if (portalRes?.animals) {
        const map: Record<string, any> = {};
        for (const a of portalRes.animals) {
          if (a.dogId) map[a.dogId] = a;
        }
        setPortalByDogId(map);
      }
    } catch { toast.error('로드 실패'); }
    setLoading(false);
  }, [filterShelterId, canViewPortal, perms.adoption_view]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (isAdminOrAbove && perms.adoption_view) {
      sheltersApi.getAll().then((d: any) => setShelters(Array.isArray(d) ? d : d?.shelters || [])).catch(() => {});
    }
  }, [isAdminOrAbove, perms.adoption_view]);

  const handleRegisterToPortal = async (dog: any) => {
    if (!dog?.id) return;
    setImportingDogId(dog.id);
    try {
      const res = await adoptPortalApi.importDog(dog.id);
      if (res?.animal) {
        setPortalByDogId((prev) => ({ ...prev, [dog.id]: res.animal }));
      }
      toast.success(`"${dog.name}"이(가) 입양 포털에 등록되었습니다.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || '포털 등록에 실패했습니다.');
    } finally {
      setImportingDogId(null);
    }
  };

  const handlePortalStatusChange = async (dogId: string, portalAnimal: any, nextStatus: string) => {
    setUpdatingPortalId(portalAnimal.id);
    try {
      const res = await adoptPortalApi.updateAnimal(portalAnimal.id, { status: nextStatus });
      setPortalByDogId((prev) => ({
        ...prev,
        [dogId]: res?.animal || { ...portalAnimal, status: nextStatus },
      }));
      toast.success(`포털 공개 상태가 "${nextStatus}"(으)로 변경되었습니다.`);
    } catch (e: any) {
      toast.error(e?.response?.data?.error || '포털 상태 변경에 실패했습니다.');
    } finally {
      setUpdatingPortalId(null);
    }
  };

  const renderPortalButton = (dog: any) => {
    if (!canUsePortal || !dog?.id) return null;
    const portalAnimal = portalByDogId[dog.id];
    if (portalAnimal) {
      const isUrgent = portalAnimal.status === '긴급 임시보호';
      const isFoster = portalAnimal.status === '임시보호 중';
      const isHidden = portalAnimal.status === '비공개';
      const selectTone = isUrgent
        ? 'bg-red-50 text-red-700 border-red-200'
        : isFoster
        ? 'bg-blue-50 text-blue-700 border-blue-200'
        : isHidden
        ? 'bg-gray-100 text-gray-600 border-gray-200'
        : 'bg-indigo-50 text-[#2d3082] border-indigo-200';
      return (
        <select
          aria-label="포털 공개 상태"
          disabled={updatingPortalId === portalAnimal.id}
          value={portalAnimal.status}
          onChange={(e) => handlePortalStatusChange(dog.id, portalAnimal, e.target.value)}
          className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border focus:outline-none focus:ring-2 focus:ring-korean-500 disabled:opacity-50 ${selectTone}`}
        >
          {ADOPT_STATUSES.filter((s) => s !== '입양 완료').map((s) => (
            <option key={s} value={s} className="bg-white text-gray-900">
              포털: {s}
            </option>
          ))}
        </select>
      );
    }
    return (
      <button
        onClick={() => handleRegisterToPortal(dog)}
        disabled={importingDogId === dog.id}
        className="flex items-center gap-1 border border-indigo-200 text-[#2d3082] hover:bg-indigo-50 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50"
      >
        <Globe className="w-3.5 h-3.5" /> {importingDogId === dog.id ? '등록 중...' : '포털 등록'}
      </button>
    );
  };

  const handleAdopt = async () => {
    if (!adoptModal || !adopterName.trim()) { toast.error('입양자 이름을 입력하세요.'); return; }
    setAdopting(true);
    try {
      await dogsApi.adopt(adoptModal.id, { adopterName, adopterContact, notes: adopterNotes });
      toast.success(`${adoptModal.name} 입양 처리 완료`);
      setAdoptModal(null);
      setAdopterName(''); setAdopterContact(''); setAdopterNotes('');
      load();
    } catch (e: any) { toast.error(e.response?.data?.error || '처리 실패'); }
    setAdopting(false);
  };

  const handleFosterStart = async () => {
    if (!fosterModal || !fosterName.trim()) { toast.error('임시 보호자 이름을 입력하세요.'); return; }
    setFostering(true);
    try {
      await fosterApi.start({ dogId: fosterModal.id, fosterName, fosterContact, fosterAddress, notes: fosterNotes });
      toast.success(`${fosterModal.name} 임시 보호 시작`);
      setFosterModal(null);
      setFosterName(''); setFosterContact(''); setFosterAddress(''); setFosterNotes('');
      load();
    } catch (e: any) { toast.error(e.response?.data?.error || '처리 실패'); }
    setFostering(false);
  };

  const openReturnModal = (type: 'foster' | 'unadopt', item: any) => {
    setReturnModal(type === 'foster' ? { type, record: item } : { type, dog: item });
  };

  const handleReturnConfirm = async () => {
    if (!returnModal) return;
    setReturning(true);
    try {
      if (returnModal.type === 'foster') {
        await fosterApi.end(returnModal.record.id, {});
        toast.success('임시 보호가 종료되었습니다.');
      } else {
        await dogsApi.unadopt(returnModal.dog.id, {});
        toast.success('입양이 취소되었습니다.');
      }
      setReturnModal(null);
      load();
    } catch (e: any) {
      toast.error(e.response?.data?.error || '처리 실패');
    }
    setReturning(false);
  };

  const handleFosterEnd = (record: any) => openReturnModal('foster', record);

  const handleUnadopt = (dog: any) => openReturnModal('unadopt', dog);

  const handleDocUpload = async (recordId: string, file: File) => {
    if (!docName.trim()) { toast.error('문서 이름을 입력하세요.'); return; }
    setDocUploading(true);
    try {
      const res = await fosterApi.uploadDocument(recordId, file, docName);
      toast.success('문서가 업로드되었습니다.');
      setDocName('');
      // refresh detail
      const updated = await fosterApi.getAll({ status: 'ACTIVE', ...(filterShelterId ? { shelterId: filterShelterId } : {}) });
      setFosterRecords(updated.records || []);
      const refreshed = updated.records?.find((r: any) => r.id === recordId);
      if (refreshed) setFosterDetailModal(refreshed);
    } catch { toast.error('업로드 실패'); }
    setDocUploading(false);
  };

  const handleDocDelete = async (recordId: string, docId: string) => {
    if (!confirm('문서를 삭제하시겠습니까?')) return;
    try {
      await fosterApi.deleteDocument(recordId, docId);
      toast.success('삭제되었습니다.');
      const updated = await fosterApi.getAll({ status: 'ACTIVE', ...(filterShelterId ? { shelterId: filterShelterId } : {}) });
      setFosterRecords(updated.records || []);
      const refreshed = updated.records?.find((r: any) => r.id === recordId);
      if (refreshed) setFosterDetailModal(refreshed);
    } catch { toast.error('삭제 실패'); }
  };

  const filterDogs = (list: any[]) =>
    list
      .filter(d => !search || d.name?.toLowerCase().includes(search.toLowerCase()) || d.breed?.toLowerCase().includes(search.toLowerCase()))
      .slice()
      .sort((a, b) => {
        const pa = portalByDogId[a.id];
        const pb = portalByDogId[b.id];
        const aRank = pa ? (pa.status === '긴급 임시보호' ? 0 : 1) : 2;
        const bRank = pb ? (pb.status === '긴급 임시보호' ? 0 : 1) : 2;
        return aRank - bRank;
      });

  const stats = {
    available: dogs.length,
    eligible: eligibleDogs.length,
    foster: fosterDogs.length,
    adopted: adoptedDogs.length,
    thisMonth: adoptedDogs.filter(d => {
      if (!d.adoptionDate) return false;
      const m = new Date(d.adoptionDate); const now = new Date();
      return m.getMonth() === now.getMonth() && m.getFullYear() === now.getFullYear();
    }).length,
  };

  const apiUrl = '';

  const DogRow = ({ dog, children }: { dog: any; children: React.ReactNode }) => (
    <tr className="hover:bg-pink-50/30 transition-colors">
      <td className="px-5 py-3.5">
        <div className="flex items-center gap-3">
          {dog.photo ? (
            <img src={dog.photo.startsWith('http') ? dog.photo : `${apiUrl}${dog.photo}`}
              alt={dog.name} className="w-9 h-9 rounded-full object-cover" />
          ) : (
            <div className="w-9 h-9 bg-pink-100 rounded-full flex items-center justify-center text-pink-600 font-bold text-sm">
              {dog.name[0]}
            </div>
          )}
          <div>
            <button onClick={() => setSelectedDog(dog)}
              className="font-semibold text-gray-800 hover:text-korean-600 hover:underline text-left">
              {dog.name}
            </button>
            {dog.registrationNumber && <p className="text-xs text-gray-400">{dog.registrationNumber}</p>}
          </div>
        </div>
      </td>
      <td className="px-4 py-3.5 hidden sm:table-cell text-gray-600 text-xs">
        <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5 text-gray-400" />{dog.shelter?.name}</span>
      </td>
      <td className="px-4 py-3.5 hidden md:table-cell text-gray-600 text-xs">
        {dog.breed || '-'}{dog.age != null ? ` · ${dog.age}살` : ''}
      </td>
      <td className="px-4 py-3.5 hidden md:table-cell text-gray-600 text-xs">
        {dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-'}
        {dog.neutered && <span className="ml-1 text-green-600">(중성화)</span>}
      </td>
      {children}
    </tr>
  );

  if (user && !perms.adoption_view) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 px-6 text-center space-y-2">
        <HandHeart className="w-12 h-12 mx-auto text-gray-300" />
        <h2 className="text-lg font-bold text-gray-900">접근 권한이 없습니다</h2>
        <p className="text-sm text-gray-500">입양 관리 페이지에 접근할 권한이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">입양 관리</h1>
          <p className="text-gray-500 text-sm mt-1">임시 보호 → 입양 전 과정을 관리합니다</p>
        </div>
        <div className="w-12 h-12 bg-pink-100 rounded-2xl flex items-center justify-center">
          <HandHeart className="w-6 h-6 text-pink-500" />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
        {[
          { label: '입양 대기', value: stats.available, color: 'text-green-500' },
          { label: '임시 보호 가능', value: stats.eligible, color: 'text-teal-500' },
          { label: '임시 보호 중', value: stats.foster, color: 'text-blue-500' },
          { label: '총 입양 완료', value: stats.adopted, color: 'text-pink-500' },
          { label: '이번 달 입양', value: stats.thisMonth, color: 'text-purple-500' },
        ].map((s, idx) => (
          <div key={s.label} className={`bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center ${idx === 4 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <p className={`text-3xl font-bold ${s.color}`}>{s.value}</p>
            <p className="text-sm text-gray-500 mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-44">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="이름 또는 품종 검색..."
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
        </div>
        {isAdminOrAbove && shelters.length > 0 && (
          <select value={filterShelterId} onChange={e => setFilterShelterId(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none">
            <option value="">전체 보호소</option>
            {shelters.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button onClick={load} className="p-2.5 border border-gray-200 rounded-xl hover:bg-gray-50">
          <RefreshCw className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit flex-wrap">
        {[
          { key: 'available', label: '입양 대기', count: stats.available, color: 'bg-green-100 text-green-700' },
          { key: 'eligible', label: '임시 보호 가능', count: stats.eligible, color: 'bg-teal-100 text-teal-700' },
          { key: 'foster', label: '임시 보호 중', count: stats.foster, color: 'bg-blue-100 text-blue-700' },
          { key: 'adopted', label: '입양 완료', count: stats.adopted, color: 'bg-pink-100 text-pink-700' },
        ].map(t => (
          <button key={t.key} onClick={() => setTab(t.key as TabType)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${tab === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
            {t.label}
            <span className={`ml-1.5 text-xs px-1.5 py-0.5 rounded-full ${t.color}`}>{t.count}</span>
          </button>
        ))}
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-4 border-pink-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">

          {/* ── 입양 대기 ── */}
          {tab === 'available' && (
            filterDogs(dogs).length === 0 ? (
              <div className="py-14 text-center text-gray-400">
                <HandHeart className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>입양 대기 중인 강아지가 없습니다</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-gray-500 font-medium">강아지</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden sm:table-cell">보호소</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">품종 / 나이</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">성별</th>
                    <th className="px-4 py-3.5 text-right text-gray-500 font-medium">처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filterDogs(dogs).map(dog => (
                    <DogRow key={dog.id} dog={dog}>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-2 justify-end flex-wrap">
                          {renderPortalButton(dog)}
                          {canManageFoster && (
                            <button onClick={() => { setFosterModal(dog); setFosterName(''); setFosterContact(''); setFosterAddress(''); setFosterNotes(''); }}
                              className="flex items-center gap-1 border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs px-3 py-1.5 rounded-lg transition-colors">
                              <Home className="w-3.5 h-3.5" /> 임시 보호
                            </button>
                          )}
                          {perms.adoption_start && (
                            <button onClick={() => { setAdoptModal(dog); setAdopterName(''); setAdopterContact(''); setAdopterNotes(''); }}
                              className="flex items-center gap-1 bg-pink-500 hover:bg-pink-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                              <Heart className="w-3.5 h-3.5" /> 입양
                            </button>
                          )}
                        </div>
                      </td>
                    </DogRow>
                  ))}
                </tbody>
              </table>
            )
          )}

          {/* ── 임시 보호 가능 ── */}
          {tab === 'eligible' && (
            filterDogs(eligibleDogs).length === 0 ? (
              <div className="py-14 text-center text-gray-400">
                <Home className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>임시 보호 가능으로 표시된 강아지가 없습니다</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-gray-500 font-medium">강아지</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden sm:table-cell">보호소</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">품종 / 나이</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">성별</th>
                    <th className="px-4 py-3.5 text-right text-gray-500 font-medium">처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filterDogs(eligibleDogs).map(dog => (
                    <DogRow key={dog.id} dog={dog}>
                      <td className="px-4 py-3.5">
                        <div className="flex gap-2 justify-end flex-wrap">
                          {renderPortalButton(dog)}
                          {canManageFoster && (
                            <button onClick={() => { setFosterModal(dog); setFosterName(''); setFosterContact(''); setFosterAddress(''); setFosterNotes(''); }}
                              className="flex items-center gap-1 bg-teal-500 hover:bg-teal-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                              <Home className="w-3.5 h-3.5" /> 임시 보호 시작
                            </button>
                          )}
                          {perms.adoption_start && (
                            <button onClick={() => { setAdoptModal(dog); setAdopterName(''); setAdopterContact(''); setAdopterNotes(''); }}
                              className="flex items-center gap-1 bg-pink-500 hover:bg-pink-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                              <Heart className="w-3.5 h-3.5" /> 입양
                            </button>
                          )}
                        </div>
                      </td>
                    </DogRow>
                  ))}
                </tbody>
              </table>
            )
          )}

          {/* ── 임시 보호 중 ── */}
          {tab === 'foster' && (
            fosterRecords.filter(r => {
              const q = search.trim().toLowerCase();
              if (!q) return true;
              return (
                r.dog?.name?.toLowerCase().includes(q) ||
                r.fosterName?.toLowerCase().includes(q) ||
                r.fosterContact?.toLowerCase().includes(q)
              );
            }).length === 0 ? (
              <div className="py-14 text-center text-gray-400">
                <Home className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>임시 보호 중인 강아지가 없습니다</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-gray-500 font-medium">강아지</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden sm:table-cell">보호소</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium">임시 보호자</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">시작일</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden lg:table-cell">문서</th>
                    <th className="px-4 py-3.5 text-right text-gray-500 font-medium">처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {fosterRecords
                    .filter(r => {
                      const q = search.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        r.dog?.name?.toLowerCase().includes(q) ||
                        r.fosterName?.toLowerCase().includes(q) ||
                        r.fosterContact?.toLowerCase().includes(q)
                      );
                    })
                    .slice()
                    .sort((a, b) => {
                      const pa = a.dog?.id ? portalByDogId[a.dog.id] : undefined;
                      const pb = b.dog?.id ? portalByDogId[b.dog.id] : undefined;
                      const aRank = pa ? (pa.status === '긴급 임시보호' ? 0 : 1) : 2;
                      const bRank = pb ? (pb.status === '긴급 임시보호' ? 0 : 1) : 2;
                      return aRank - bRank;
                    })
                    .map(record => {
                      const dog = record.dog;
                      const docs = safeParseDocs(record.documents);
                      return (
                        <tr key={record.id} className="hover:bg-blue-50/30 transition-colors">
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-3">
                              {dog?.photo ? (
                                <img src={dog.photo.startsWith('http') ? dog.photo : `${apiUrl}${dog.photo}`}
                                  alt={dog.name} className="w-9 h-9 rounded-full object-cover" />
                              ) : (
                                <div className="w-9 h-9 bg-blue-100 rounded-full flex items-center justify-center text-blue-600 font-bold text-sm">
                                  {dog?.name?.[0]}
                                </div>
                              )}
                              <button onClick={() => setSelectedDog(dog)}
                                className="font-semibold text-gray-800 hover:text-korean-600 hover:underline text-left">
                                {dog?.name}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3.5 hidden sm:table-cell text-gray-600 text-xs">{dog?.shelter?.name}</td>
                          <td className="px-4 py-3.5">
                            <p className="text-sm font-medium text-gray-800">{record.fosterName}</p>
                            {record.fosterContact && <p className="text-xs text-gray-400">{record.fosterContact}</p>}
                          </td>
                          <td className="px-4 py-3.5 hidden md:table-cell text-gray-500 text-xs">
                            {new Date(record.startDate).toLocaleDateString('ko-KR')}
                          </td>
                          <td className="px-4 py-3.5 hidden lg:table-cell">
                            {canManageFoster ? (
                              <button onClick={() => setFosterDetailModal(record)}
                                className="flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-medium">
                                <FileText className="w-3.5 h-3.5" />
                                문서 {docs.length > 0 ? `(${docs.length})` : '추가'}
                              </button>
                            ) : (
                              <span className="text-xs text-gray-400">{docs.length > 0 ? `${docs.length}건` : '-'}</span>
                            )}
                          </td>
                          <td className="px-4 py-3.5 text-right">
                            <div className="flex gap-2 justify-end flex-wrap">
                              {renderPortalButton(dog)}
                              {canManageFoster && (
                                <button onClick={() => setFosterDetailModal(record)}
                                  className="lg:hidden flex items-center gap-1 border border-blue-200 text-blue-600 hover:bg-blue-50 text-xs px-2 py-1.5 rounded-lg">
                                  <FileText className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {perms.adoption_start && (
                                <button onClick={() => { setAdoptModal(dog); setAdopterName(''); setAdopterContact(''); setAdopterNotes(''); }}
                                  className="flex items-center gap-1 bg-pink-500 hover:bg-pink-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors">
                                  <Heart className="w-3.5 h-3.5" /> 입양
                                </button>
                              )}
                              {canManageFoster && (
                                <button onClick={() => handleFosterEnd(record)}
                                  disabled={processing === record.id}
                                  className="flex items-center gap-1 border border-gray-200 text-gray-600 hover:bg-gray-50 text-xs px-3 py-1.5 rounded-lg transition-colors disabled:opacity-50">
                                  <XCircle className="w-3.5 h-3.5" /> 종료
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            )
          )}

          {/* ── 입양 완료 ── */}
          {tab === 'adopted' && (
            filterDogs(adoptedDogs).length === 0 ? (
              <div className="py-14 text-center text-gray-400">
                <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
                <p>입양 완료된 강아지가 없습니다</p>
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3.5 text-gray-500 font-medium">강아지</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden sm:table-cell">보호소</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">품종 / 나이</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">성별</th>
                    <th className="px-4 py-3.5 text-right text-gray-500 font-medium">처리</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filterDogs(adoptedDogs).map(dog => (
                    <DogRow key={dog.id} dog={dog}>
                      <td className="px-4 py-3.5 text-right">
                        {perms.adoption_start && (
                          <button onClick={() => handleUnadopt(dog)} disabled={processing === dog.id}
                            className="flex items-center gap-1 border border-red-200 text-red-500 hover:bg-red-50 text-xs px-3 py-1.5 rounded-lg transition-colors ml-auto disabled:opacity-50">
                            <XCircle className="w-3.5 h-3.5" /> 취소
                          </button>
                        )}
                      </td>
                    </DogRow>
                  ))}
                </tbody>
              </table>
            )
          )}
        </div>
      )}

      {/* ── 강아지 상세 모달 ── */}
      {selectedDog && (
        <DogModal
          dogId={selectedDog.id}
          isOpen={!!selectedDog}
          onClose={() => setSelectedDog(null)}
          onUpdate={load}
        />
      )}

      {/* ── 입양 모달 ── */}
      <Modal isOpen={!!adoptModal} onClose={() => setAdoptModal(null)} title="입양 처리" size="sm">
        <div className="space-y-4">
          {adoptModal && (
            <div className="bg-pink-50 rounded-xl p-3 flex items-center gap-3">
              <div className="w-10 h-10 bg-pink-200 rounded-full flex items-center justify-center text-pink-700 font-bold">
                {adoptModal.name[0]}
              </div>
              <div>
                <p className="font-semibold text-gray-800">{adoptModal.name}</p>
                <p className="text-xs text-gray-500">{adoptModal.breed || ''} · {adoptModal.shelter?.name}</p>
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">입양자 이름 *</label>
            <input value={adopterName} onChange={e => setAdopterName(e.target.value)} placeholder="홍길동"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">연락처</label>
            <input value={adopterContact} onChange={e => setAdopterContact(e.target.value)} placeholder="010-0000-0000"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">메모</label>
            <textarea value={adopterNotes} onChange={e => setAdopterNotes(e.target.value)} rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setAdoptModal(null)}>취소</Button>
            <Button loading={adopting} onClick={handleAdopt}>
              <Heart className="w-4 h-4" /> 입양 처리
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── 임시 보호 시작 모달 ── */}
      <Modal isOpen={!!fosterModal} onClose={() => setFosterModal(null)} title="임시 보호 시작" size="sm">
        <div className="space-y-4">
          {fosterModal && (
            <div className="bg-blue-50 rounded-xl p-3 flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-200 rounded-full flex items-center justify-center text-blue-700 font-bold">
                {fosterModal.name[0]}
              </div>
              <div>
                <p className="font-semibold text-gray-800">{fosterModal.name}</p>
                <p className="text-xs text-gray-500">{fosterModal.shelter?.name}</p>
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">임시 보호자 이름 *</label>
            <input value={fosterName} onChange={e => setFosterName(e.target.value)} placeholder="홍길동"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">연락처</label>
            <input value={fosterContact} onChange={e => setFosterContact(e.target.value)} placeholder="010-0000-0000"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">주소</label>
            <input value={fosterAddress} onChange={e => setFosterAddress(e.target.value)} placeholder="서울시 ..."
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">메모</label>
            <textarea value={fosterNotes} onChange={e => setFosterNotes(e.target.value)} rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setFosterModal(null)}>취소</Button>
            <Button loading={fostering} onClick={handleFosterStart}>
              <Home className="w-4 h-4" /> 임시 보호 시작
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── 문서 관리 모달 ── */}
      <Modal isOpen={!!fosterDetailModal} onClose={() => setFosterDetailModal(null)} title="임시 보호 문서 관리" size="md">
        {fosterDetailModal && (
          <div className="space-y-5">
            {/* 보호자 정보 */}
            <div className="bg-blue-50 rounded-xl p-4 grid grid-cols-2 gap-2 text-sm">
              <div><span className="text-gray-500">강아지</span><p className="font-semibold text-gray-800">{fosterDetailModal.dog?.name}</p></div>
              <div><span className="text-gray-500">임시 보호자</span><p className="font-semibold text-gray-800">{fosterDetailModal.fosterName}</p></div>
              <div><span className="text-gray-500">연락처</span><p className="text-gray-700">{fosterDetailModal.fosterContact || '-'}</p></div>
              <div><span className="text-gray-500">주소</span><p className="text-gray-700">{fosterDetailModal.fosterAddress || '-'}</p></div>
              <div className="col-span-2"><span className="text-gray-500">시작일</span><p className="text-gray-700">{new Date(fosterDetailModal.startDate).toLocaleDateString('ko-KR')}</p></div>
            </div>

            {/* 문서 목록 */}
            <div>
              <h3 className="text-sm font-semibold text-gray-700 mb-3">첨부 문서</h3>
              {(() => {
                const docs = safeParseDocs(fosterDetailModal.documents);
                return docs.length === 0 ? (
                  <p className="text-sm text-gray-400 py-4 text-center">첨부된 문서가 없습니다</p>
                ) : (
                  <div className="space-y-2">
                    {docs
                      .filter((doc: any) => typeof doc?.url === 'string' && doc.url.startsWith('/uploads/'))
                      .map((doc: any) => (
                      <div key={doc.id} className="flex items-center gap-3 p-3 border border-gray-100 rounded-xl hover:bg-gray-50">
                        <FileText className="w-5 h-5 text-blue-500 shrink-0" />
                        <span className="flex-1 text-sm text-gray-800 font-medium truncate">{doc.name}</span>
                        <span className="text-xs text-gray-400">{new Date(doc.uploadedAt).toLocaleDateString('ko-KR')}</span>
                        <div className="flex gap-1">
                          <a href={doc.url}
                            target="_blank" rel="noopener noreferrer"
                            className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg" title="보기">
                            <Eye className="w-4 h-4" />
                          </a>
                          <a href={doc.url}
                            download={doc.name}
                            className="p-1.5 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded-lg" title="다운로드">
                            <Download className="w-4 h-4" />
                          </a>
                          <button onClick={() => window.open(doc.url, '_blank', 'noopener,noreferrer')}
                            className="p-1.5 text-gray-400 hover:text-purple-600 hover:bg-purple-50 rounded-lg" title="인쇄">
                            <Printer className="w-4 h-4" />
                          </button>
                          <button onClick={() => handleDocDelete(fosterDetailModal.id, doc.id)}
                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg" title="삭제">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>

            {/* 문서 업로드 */}
            <div className="border-t border-gray-100 pt-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-3">문서 추가</h3>
              <div className="space-y-2">
                <input value={docName} onChange={e => setDocName(e.target.value)}
                  placeholder="문서 이름 (예: 임시 보호 동의서, 건강 검진표...)"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-400" />
                <label className={`flex items-center justify-center gap-2 w-full py-3 border-2 border-dashed rounded-xl cursor-pointer transition-colors ${docName.trim() ? 'border-blue-300 hover:bg-blue-50 text-blue-600' : 'border-gray-200 text-gray-400 cursor-not-allowed'}`}>
                  {docUploading ? (
                    <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <Upload className="w-4 h-4" />
                  )}
                  <span className="text-sm font-medium">{docUploading ? '업로드 중...' : '파일 선택 (PDF, 이미지)'}</span>
                  <input type="file" accept=".pdf,image/*" className="hidden" disabled={!docName.trim() || docUploading}
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (f) handleDocUpload(fosterDetailModal.id, f);
                      e.target.value = '';
                    }} />
                </label>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* ── 보호소 복귀 모달 (임시 보호 종료 / 입양 취소) ── */}
      <Modal
        isOpen={!!returnModal}
        onClose={() => setReturnModal(null)}
        title={returnModal?.type === 'foster' ? '임시 보호 종료 — 보호소 복귀' : '입양 취소 — 보호소 복귀'}
        size="sm"
      >
        {returnModal && (
          <div className="space-y-4">
            <div className="bg-amber-50 rounded-xl p-3 text-sm text-amber-800">
              <p className="font-medium">
                {returnModal.type === 'foster'
                  ? `${returnModal.record.dog?.name}의 임시 보호를 종료하고 보호소로 복귀 처리하시겠습니까?`
                  : `${returnModal.dog.name}의 입양을 취소하고 보호소로 복귀 처리하시겠습니까?`}
              </p>
            </div>

            <div className="flex gap-2 justify-end pt-1">
              <Button variant="ghost" onClick={() => setReturnModal(null)}>취소</Button>
              <Button loading={returning} onClick={handleReturnConfirm}>
                보호소 복귀 확인
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
