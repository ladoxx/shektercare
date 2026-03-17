'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { dogsApi, sheltersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { UserRole } from '@/types';
import { HandHeart, Search, RefreshCw, Heart, CheckCircle, XCircle, Clock, Building2, Filter } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';
import toast from 'react-hot-toast';

export default function AdoptionPage() {
  const { user } = useAuth();
  const [dogs, setDogs] = useState<any[]>([]);
  const [adoptedDogs, setAdoptedDogs] = useState<any[]>([]);
  const [shelters, setShelters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'available' | 'adopted'>('available');
  const [search, setSearch] = useState('');
  const [filterShelterId, setFilterShelterId] = useState('');

  // Adopt modal
  const [adoptModal, setAdoptModal] = useState<any>(null);
  const [adopterName, setAdopterName] = useState('');
  const [adopterContact, setAdopterContact] = useState('');
  const [adopterNotes, setAdopterNotes] = useState('');
  const [adopting, setAdopting] = useState(false);

  // Unadopt
  const [unadopting, setUnadopting] = useState<string | null>(null);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params: any = { limit: '200' };
      if (filterShelterId) params.shelterId = filterShelterId;

      const [availRes, adoptedRes] = await Promise.all([
        dogsApi.getAll({ ...params, status: 'IN_SHELTER' }),
        dogsApi.getAll({ ...params, status: 'ADOPTED' }),
      ]);
      setDogs(availRes.dogs || []);
      setAdoptedDogs(adoptedRes.dogs || []);
    } catch { toast.error('로드 실패'); }
    setLoading(false);
  }, [filterShelterId]);

  useEffect(() => {
    load();
    sheltersApi.getAll().then((d: any) => setShelters(d.shelters || [])).catch(() => {});
  }, [load]);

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

  const handleUnadopt = async (dog: any) => {
    if (!confirm(`${dog.name}의 입양을 취소하시겠습니까?`)) return;
    setUnadopting(dog.id);
    try {
      await dogsApi.unadopt(dog.id);
      toast.success('입양이 취소되었습니다.');
      load();
    } catch { toast.error('처리 실패'); }
    setUnadopting(null);
  };

  const filterDogs = (list: any[]) =>
    list.filter(d => !search || d.name?.toLowerCase().includes(search.toLowerCase()) || d.breed?.toLowerCase().includes(search.toLowerCase()));

  const availFiltered = filterDogs(dogs);
  const adoptedFiltered = filterDogs(adoptedDogs);

  const stats = {
    available: dogs.length,
    adopted: adoptedDogs.length,
    thisMonth: adoptedDogs.filter(d => {
      if (!d.adoptionDate) return false;
      const m = new Date(d.adoptionDate);
      const now = new Date();
      return m.getMonth() === now.getMonth() && m.getFullYear() === now.getFullYear();
    }).length,
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">입양 관리</h1>
          <p className="text-gray-500 text-sm mt-1">입양 대기 강아지 및 입양 현황을 관리합니다</p>
        </div>
        <div className="w-12 h-12 bg-pink-100 rounded-2xl flex items-center justify-center">
          <HandHeart className="w-6 h-6 text-pink-500" />
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center">
          <p className="text-3xl font-bold text-green-500">{stats.available}</p>
          <p className="text-sm text-gray-500 mt-1">입양 대기</p>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center">
          <p className="text-3xl font-bold text-pink-500">{stats.adopted}</p>
          <p className="text-sm text-gray-500 mt-1">총 입양 완료</p>
        </div>
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-gray-100 text-center">
          <p className="text-3xl font-bold text-purple-500">{stats.thisMonth}</p>
          <p className="text-sm text-gray-500 mt-1">이번 달 입양</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-44">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="이름 또는 품종 검색..."
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
        </div>
        {shelters.length > 0 && (
          <select value={filterShelterId} onChange={e => setFilterShelterId(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400">
            <option value="">전체 보호소</option>
            {shelters.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button onClick={load} className="p-2.5 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
          <RefreshCw className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit">
        <button onClick={() => setTab('available')}
          className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${tab === 'available' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          입양 대기 <span className="ml-1 text-xs bg-green-100 text-green-700 px-1.5 py-0.5 rounded-full">{stats.available}</span>
        </button>
        <button onClick={() => setTab('adopted')}
          className={`px-5 py-2 rounded-lg text-sm font-medium transition-all ${tab === 'adopted' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500'}`}>
          입양 완료 <span className="ml-1 text-xs bg-pink-100 text-pink-700 px-1.5 py-0.5 rounded-full">{stats.adopted}</span>
        </button>
      </div>

      {/* List */}
      {loading ? (
        <div className="flex justify-center py-12">
          <div className="w-8 h-8 border-4 border-pink-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          {tab === 'available' ? (
            availFiltered.length === 0 ? (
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
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden lg:table-cell">특이사항</th>
                    <th className="px-4 py-3.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {availFiltered.map(dog => (
                    <tr key={dog.id} className="hover:bg-pink-50/30 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {dog.photo ? (
                            <img src={dog.photo} alt={dog.name} className="w-9 h-9 rounded-full object-cover" />
                          ) : (
                            <div className="w-9 h-9 bg-pink-100 rounded-full flex items-center justify-center text-pink-600 font-bold text-sm">
                              {dog.name[0]}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-gray-800">{dog.name}</p>
                            {dog.registrationNumber && <p className="text-xs text-gray-400">{dog.registrationNumber}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 hidden sm:table-cell text-gray-600 text-xs">
                        <span className="flex items-center gap-1"><Building2 className="w-3.5 h-3.5 text-gray-400" />{dog.shelter?.name}</span>
                        {dog.section && <span className="text-gray-400">{dog.section.name}</span>}
                      </td>
                      <td className="px-4 py-3.5 hidden md:table-cell text-gray-600 text-xs">
                        {dog.breed || '-'}{dog.age ? ` · ${dog.age}살` : ''}
                      </td>
                      <td className="px-4 py-3.5 hidden md:table-cell text-gray-600 text-xs">
                        {dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-'}
                        {dog.neutered && <span className="ml-1 text-green-600">(중성화)</span>}
                      </td>
                      <td className="px-4 py-3.5 hidden lg:table-cell text-xs text-gray-500 max-w-32 truncate">
                        {dog.specialCare ? '⚠️ 특별관리' : dog.character || '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button onClick={() => { setAdoptModal(dog); setAdopterName(''); setAdopterContact(''); setAdopterNotes(''); }}
                          className="flex items-center gap-1.5 bg-pink-500 hover:bg-pink-600 text-white text-xs px-3 py-1.5 rounded-lg transition-colors ml-auto">
                          <Heart className="w-3.5 h-3.5" /> 입양 처리
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          ) : (
            adoptedFiltered.length === 0 ? (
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
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">입양자</th>
                    <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden lg:table-cell">입양일</th>
                    <th className="px-4 py-3.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {adoptedFiltered.map(dog => (
                    <tr key={dog.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-3">
                          {dog.photo ? (
                            <img src={dog.photo} alt={dog.name} className="w-9 h-9 rounded-full object-cover" />
                          ) : (
                            <div className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center text-gray-500 font-bold text-sm">
                              {dog.name[0]}
                            </div>
                          )}
                          <div>
                            <p className="font-semibold text-gray-800">{dog.name}</p>
                            <p className="text-xs text-gray-400">{dog.breed || '-'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 hidden sm:table-cell text-gray-600 text-xs">
                        {dog.shelter?.name}
                      </td>
                      <td className="px-4 py-3.5 hidden md:table-cell text-gray-600 text-xs">
                        {dog.adopterName || '-'}
                        {dog.adopterContact && <p className="text-gray-400">{dog.adopterContact}</p>}
                      </td>
                      <td className="px-4 py-3.5 hidden lg:table-cell text-gray-500 text-xs">
                        {dog.adoptionDate ? new Date(dog.adoptionDate).toLocaleDateString('ko-KR') : '-'}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button onClick={() => handleUnadopt(dog)}
                          disabled={unadopting === dog.id}
                          className="flex items-center gap-1.5 border border-red-200 text-red-500 hover:bg-red-50 text-xs px-3 py-1.5 rounded-lg transition-colors ml-auto disabled:opacity-50">
                          <XCircle className="w-3.5 h-3.5" /> 입양 취소
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )
          )}
        </div>
      )}

      {/* Adopt Modal */}
      <Modal isOpen={!!adoptModal} onClose={() => setAdoptModal(null)} title="입양 처리" size="sm">
        <div className="space-y-4">
          {adoptModal && (
            <div className="bg-pink-50 rounded-xl p-3 flex items-center gap-3">
              {adoptModal.photo ? (
                <img src={adoptModal.photo} alt={adoptModal.name} className="w-10 h-10 rounded-full object-cover" />
              ) : (
                <div className="w-10 h-10 bg-pink-200 rounded-full flex items-center justify-center text-pink-700 font-bold">
                  {adoptModal.name[0]}
                </div>
              )}
              <div>
                <p className="font-semibold text-gray-800">{adoptModal.name}</p>
                <p className="text-xs text-gray-500">{adoptModal.breed || ''} · {adoptModal.shelter?.name}</p>
              </div>
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">입양자 이름 *</label>
            <input value={adopterName} onChange={e => setAdopterName(e.target.value)}
              placeholder="홍길동"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">연락처</label>
            <input value={adopterContact} onChange={e => setAdopterContact(e.target.value)}
              placeholder="010-0000-0000"
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">메모 (선택)</label>
            <textarea value={adopterNotes} onChange={e => setAdopterNotes(e.target.value)}
              placeholder="입양 관련 메모..."
              rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-pink-400" />
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="ghost" onClick={() => setAdoptModal(null)}>취소</Button>
            <Button loading={adopting} onClick={handleAdopt}
              className="bg-pink-500 hover:bg-pink-600 text-white">
              <Heart className="w-4 h-4" /> 입양 처리
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
