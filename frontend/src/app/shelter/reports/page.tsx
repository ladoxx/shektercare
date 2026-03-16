'use client';

import React, { useEffect, useState } from 'react';
import { reportsApi, sheltersApi } from '@/lib/api';
import { Shelter } from '@/types';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { BarChart3, Download, PawPrint, Grid3X3, Stethoscope, Heart } from 'lucide-react';
import { getDogStatusText, getDogStatusColor, getCageStatusText, formatDate, getGenderText } from '@/lib/utils';
import { cn } from '@/lib/utils';

type ReportTab = 'dogs' | 'cages' | 'hospital' | 'adoption';

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<ReportTab>('dogs');
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [data, setData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [shelterFilter, setShelterFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    sheltersApi.getAll().then(setShelters).catch(console.error);
  }, []);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    setIsLoading(true);
    const params: any = {};
    if (shelterFilter) params.shelterId = shelterFilter;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    try {
      let result: any[] = [];
      if (activeTab === 'dogs') result = await reportsApi.getDogs(params);
      else if (activeTab === 'cages') result = await reportsApi.getCages(params);
      else if (activeTab === 'hospital') result = await reportsApi.getHospital(params);
      else if (activeTab === 'adoption') result = await reportsApi.getAdoption(params);
      setData(result);
    } catch { setData([]); }
    finally { setIsLoading(false); }
  };

  const handleExport = () => {
    const params: any = {};
    if (shelterFilter) params.shelterId = shelterFilter;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    if (activeTab === 'dogs') reportsApi.exportDogs(params);
    else if (activeTab === 'cages') reportsApi.exportCages(params);
    else if (activeTab === 'hospital') reportsApi.exportHospital(params);
  };

  const tabs: { id: ReportTab; label: string; icon: any }[] = [
    { id: 'dogs', label: '강아지 보고서', icon: PawPrint },
    { id: 'cages', label: '케이지 현황', icon: Grid3X3 },
    { id: 'hospital', label: '병원 기록', icon: Stethoscope },
    { id: 'adoption', label: '입양 기록', icon: Heart },
  ];

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">보고서</h1>
          <p className="text-gray-500 text-sm mt-1">데이터 조회 및 엑셀 내보내기</p>
        </div>
        {activeTab !== 'adoption' && (
          <Button variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4" />
            엑셀 내보내기
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-2 flex-wrap">
        {tabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all',
              activeTab === tab.id
                ? 'bg-korean-600 text-white'
                : 'bg-white text-gray-500 border border-gray-200 hover:border-korean-300 hover:text-korean-600'
            )}
          >
            <tab.icon className="w-4 h-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-gray-100 p-4 flex flex-wrap gap-4 items-end">
        {(activeTab === 'dogs' || activeTab === 'cages') && (
          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">보호소</label>
            <select
              className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={shelterFilter}
              onChange={e => setShelterFilter(e.target.value)}
            >
              <option value="">전체</option>
              {shelters.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
        )}
        {activeTab !== 'cages' && (
          <>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">시작일</label>
              <input type="date" className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500" value={startDate} onChange={e => setStartDate(e.target.value)} />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">종료일</label>
              <input type="date" className="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500" value={endDate} onChange={e => setEndDate(e.target.value)} />
            </div>
          </>
        )}
        <Button variant="outline" size="sm" onClick={loadData}>조회</Button>
      </div>

      {/* Data Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="flex items-center justify-center py-16">
            <LoadingSpinner size="lg" text="로딩 중..." />
          </div>
        ) : data.length === 0 ? (
          <div className="text-center py-16 text-gray-400">
            <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30" />
            <p>데이터가 없습니다.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            {activeTab === 'dogs' && (
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이름</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">품종</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">성별</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">나이</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">위치</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입소일</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((dog: any) => (
                    <tr key={dog.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm font-medium">{dog.name}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{dog.breed || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{getGenderText(dog.gender)}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{dog.age ? `${dog.age}살` : '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{dog.shelter?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{dog.section?.name}{dog.cage ? ` · ${dog.cage.number}번` : ''}</td>
                      <td className="px-5 py-3">
                        <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', getDogStatusColor(dog.status))}>
                          {getDogStatusText(dog.status)}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-xs text-gray-400">{formatDate(dog.arrivalDate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'cages' && (
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">구역</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">번호</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">강아지</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">메모</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((cage: any) => (
                    <tr key={cage.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm">{cage.section?.shelter?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{cage.section?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm font-medium">{cage.number}번</td>
                      <td className="px-5 py-3">
                        <span className="text-xs text-gray-600">{getCageStatusText(cage.status)}</span>
                      </td>
                      <td className="px-5 py-3 text-sm text-gray-500">{cage.dog?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-400">{cage.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'hospital' && (
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">강아지</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입원일</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">퇴원일</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">사유</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm font-medium">{r.dog?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{r.dog?.shelter?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-orange-600">{formatDate(r.hospitalDate)}</td>
                      <td className="px-5 py-3 text-sm text-green-600">{r.returnDate ? formatDate(r.returnDate) : '재원 중'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{r.reason || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-400">{r.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {activeTab === 'adoption' && (
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">강아지</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입양자</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">연락처</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">입양일</th>
                    <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">비고</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {data.map((r: any) => (
                    <tr key={r.id} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm font-medium">{r.dog?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{r.dog?.shelter?.name || '-'}</td>
                      <td className="px-5 py-3 text-sm text-purple-600 font-medium">{r.adopterName}</td>
                      <td className="px-5 py-3 text-sm text-gray-500">{r.adopterContact || '-'}</td>
                      <td className="px-5 py-3 text-sm text-gray-600">{formatDate(r.adoptionDate)}</td>
                      <td className="px-5 py-3 text-sm text-gray-400">{r.notes || '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
