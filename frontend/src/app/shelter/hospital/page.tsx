'use client';

import React, { useState, useEffect } from 'react';
import { dogsApi, sheltersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Stethoscope, Building2, Calendar, Search, RefreshCw, User } from 'lucide-react';
import Link from 'next/link';
import DogModal from '@/components/shelter/DogModal';

export default function HospitalPage() {
  const { user } = useAuth();
  const [dogs, setDogs] = useState<any[]>([]);
  const [shelters, setShelters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterShelterId, setFilterShelterId] = useState('');
  const [selectedDogId, setSelectedDogId] = useState<string | null>(null);

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'SHELTER_ADMIN';

  const load = async () => {
    setLoading(true);
    try {
      const params: any = {};
      if (filterShelterId) params.shelterId = filterShelterId;
      const data = await dogsApi.getHospitalList(params);
      setDogs(data.dogs || []);
    } catch { }
    setLoading(false);
  };

  useEffect(() => {
    load();
    if (isAdmin) {
      sheltersApi.getAll().then((d: any) => setShelters(d.shelters || [])).catch(() => {});
    }
  }, [filterShelterId]);

  const filtered = dogs.filter(d =>
    !search ||
    d.name?.toLowerCase().includes(search.toLowerCase()) ||
    d.breed?.toLowerCase().includes(search.toLowerCase())
  );

  const formatDate = (d: string) => d ? new Date(d).toLocaleDateString('ko-KR') : '-';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">병원 관리</h1>
          <p className="text-gray-500 text-sm mt-1">현재 병원에 입원 중인 강아지 목록</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-orange-100 rounded-2xl flex items-center justify-center">
            <Stethoscope className="w-6 h-6 text-orange-500" />
          </div>
        </div>
      </div>

      {/* 통계 */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 shadow-sm border border-orange-100">
          <p className="text-sm text-gray-500">현재 입원 중</p>
          <p className="text-3xl font-bold text-orange-500 mt-1">{dogs.length}</p>
          <p className="text-xs text-gray-400 mt-1">마리</p>
        </div>
        {isAdmin && (
          <div className="bg-white rounded-2xl p-5 shadow-sm">
            <p className="text-sm text-gray-500">보호소별</p>
            <div className="mt-2 space-y-1">
              {Array.from(new Set(dogs.map(d => d.shelter?.name))).map(name => (
                <div key={name} className="flex justify-between text-sm">
                  <span className="text-gray-600 truncate">{name}</span>
                  <span className="font-semibold text-gray-800 ml-2">
                    {dogs.filter(d => d.shelter?.name === name).length}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 필터 */}
      <div className="flex gap-3 flex-wrap">
        <div className="relative flex-1 min-w-48">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text" value={search} onChange={e => setSearch(e.target.value)}
            placeholder="강아지 이름 또는 품종 검색..."
            className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
          />
        </div>
        {isAdmin && shelters.length > 0 && (
          <select
            value={filterShelterId} onChange={e => setFilterShelterId(e.target.value)}
            className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-orange-400"
          >
            <option value="">전체 보호소</option>
            {shelters.map((s: any) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        )}
        <button onClick={load} className="p-2.5 border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
          <RefreshCw className="w-4 h-4 text-gray-500" />
        </button>
      </div>

      {/* 목록 */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-orange-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center text-gray-400 shadow-sm">
          <Stethoscope className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="font-medium">현재 입원 중인 강아지가 없습니다</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3.5 text-gray-500 font-medium">강아지</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden sm:table-cell">보호소</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium">병원명</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">진료과</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden md:table-cell">입원 사유</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden lg:table-cell">입원일</th>
                <th className="text-left px-4 py-3.5 text-gray-500 font-medium hidden lg:table-cell">담당자</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map(dog => {
                const rec = dog.hospitalRecords?.[0];
                return (
                  <tr key={dog.id} className="hover:bg-orange-50/30 transition-colors">
                    <td className="px-5 py-4">
                      <button
                        onClick={() => setSelectedDogId(dog.id)}
                        className="flex items-center gap-3 text-left hover:opacity-80 transition-opacity"
                      >
                        {dog.photo ? (
                          <img src={dog.photo} alt={dog.name} className="w-9 h-9 rounded-full object-cover" />
                        ) : (
                          <div className="w-9 h-9 bg-orange-100 rounded-full flex items-center justify-center text-orange-600 font-bold text-sm">
                            {dog.name[0]}
                          </div>
                        )}
                        <div>
                          <p className="font-semibold text-gray-800 hover:text-orange-600 transition-colors">{dog.name}</p>
                          <p className="text-xs text-gray-400">{dog.breed || '-'} {dog.age ? `· ${dog.age}살` : ''}</p>
                        </div>
                      </button>
                    </td>
                    <td className="px-4 py-4 hidden sm:table-cell">
                      <span className="flex items-center gap-1 text-gray-600">
                        <Building2 className="w-3.5 h-3.5 text-gray-400" />
                        {dog.shelter?.name}
                      </span>
                      {dog.section && <p className="text-xs text-gray-400 mt-0.5">{dog.section.name}</p>}
                    </td>
                    <td className="px-4 py-4">
                      {rec?.hospitalName ? (
                        <span className="inline-flex items-center gap-1 bg-orange-50 text-orange-700 text-xs px-2.5 py-1 rounded-full font-medium">
                          <Stethoscope className="w-3 h-3" />
                          {rec.hospitalName}
                        </span>
                      ) : (
                        <span className="text-gray-400 text-xs">미입력</span>
                      )}
                    </td>
                    <td className="px-4 py-4 hidden md:table-cell text-gray-600 text-xs">
                      {rec?.department || '-'}
                    </td>
                    <td className="px-4 py-4 hidden md:table-cell text-gray-600 text-xs max-w-40 truncate">
                      {rec?.reason || '-'}
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell">
                      <span className="flex items-center gap-1 text-gray-500 text-xs">
                        <Calendar className="w-3.5 h-3.5" />
                        {formatDate(dog.hospitalDate)}
                      </span>
                    </td>
                    <td className="px-4 py-4 hidden lg:table-cell">
                      {dog.statusLogs?.[0]?.user ? (
                        <span className="flex items-center gap-1 text-gray-600 text-xs">
                          <User className="w-3.5 h-3.5 text-gray-400" />
                          {dog.statusLogs[0].user.name}
                        </span>
                      ) : (
                        <span className="text-gray-300 text-xs">-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <DogModal
        dogId={selectedDogId}
        isOpen={!!selectedDogId}
        onClose={() => setSelectedDogId(null)}
        onUpdate={load}
      />
    </div>
  );
}
