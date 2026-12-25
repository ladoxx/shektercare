'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { reportsApi, sheltersApi } from '@/lib/api';
import { Shelter } from '@/types';
import { useAuth } from '@/lib/auth';
import { usePermission } from '@/hooks/usePermission';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  BarChart3,
  Download,
  PawPrint,
  Stethoscope,
  Heart,
  Search,
  X,
  RefreshCw,
  Calendar,
  Building2,
  Phone,
  RotateCcw,
  AlertCircle,
  FileSpreadsheet,
} from 'lucide-react';
import { getDogStatusText, getDogStatusColor, formatDate, getGenderText, cn } from '@/lib/utils';
import toast from 'react-hot-toast';

type ReportTab = 'dogs' | 'hospital' | 'adoption';
type DatePreset = 'all' | '7d' | '30d' | 'year';

function toInputDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function ReportsPage() {
  const { user } = useAuth();
  const canViewReports = usePermission('report_excel');
  const [activeTab, setActiveTab] = useState<ReportTab>('dogs');
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [data, setData] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shelterFilter, setShelterFilter] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [datePreset, setDatePreset] = useState<DatePreset>('all');
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (!canViewReports) return;
    sheltersApi
      .getAll()
      .then((d: any) => setShelters(Array.isArray(d) ? d : d?.shelters || []))
      .catch(console.error);
  }, [canViewReports]);

  useEffect(() => {
    if (!canViewReports) return;
    loadData();
  }, [activeTab, canViewReports]);

  const loadData = async (overrides?: {
    shelterId?: string;
    startDate?: string;
    endDate?: string;
  }) => {
    setIsLoading(true);
    setLoadError(null);
    const sId = overrides?.shelterId !== undefined ? overrides.shelterId : shelterFilter;
    const sDate = overrides?.startDate !== undefined ? overrides.startDate : startDate;
    const eDate = overrides?.endDate !== undefined ? overrides.endDate : endDate;

    const params: any = {};
    if (sId && activeTab === 'dogs') params.shelterId = sId;
    if (sDate) params.startDate = sDate;
    if (eDate) params.endDate = eDate;

    try {
      let result: any[] = [];
      if (activeTab === 'dogs') result = await reportsApi.getDogs(params);
      else if (activeTab === 'hospital') result = await reportsApi.getHospital(params);
      else if (activeTab === 'adoption') result = await reportsApi.getAdoption(params);
      setData(Array.isArray(result) ? result : []);
    } catch {
      setLoadError('보고서 데이터를 불러오지 못했습니다.');
      toast.error('보고서 데이터를 불러오지 못했습니다.');
      setData([]);
    } finally {
      setIsLoading(false);
    }
  };

  const applyDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    const today = new Date();
    if (preset === 'all') {
      setStartDate('');
      setEndDate('');
      loadData({ startDate: '', endDate: '' });
      return;
    }
    const endStr = toInputDate(today);
    let start = new Date(today);
    if (preset === '7d') start.setDate(today.getDate() - 7);
    else if (preset === '30d') start.setDate(today.getDate() - 30);
    else if (preset === 'year') start = new Date(today.getFullYear(), 0, 1);
    const startStr = toInputDate(start);
    setStartDate(startStr);
    setEndDate(endStr);
    loadData({ startDate: startStr, endDate: endStr });
  };

  const resetFilters = () => {
    setShelterFilter('');
    setStartDate('');
    setEndDate('');
    setDatePreset('all');
    setSearchQuery('');
    loadData({ shelterId: '', startDate: '', endDate: '' });
  };

  const handleExport = async () => {
    const params: any = {};
    if (shelterFilter && activeTab === 'dogs') params.shelterId = shelterFilter;
    if (startDate) params.startDate = startDate;
    if (endDate) params.endDate = endDate;

    if (activeTab === 'dogs') {
      try {
        await reportsApi.exportDogs(params);
        toast.success('강아지 보고서 엑셀을 다운로드했습니다.');
      } catch (err: any) {
        toast.error(err?.message || '강아지 보고서 다운로드에 실패했습니다.');
      }
    } else if (activeTab === 'hospital') {
      try {
        await reportsApi.exportHospital(params);
        toast.success('병원 기록 엑셀을 다운로드했습니다.');
      } catch (err: any) {
        toast.error(err?.message || '병원 기록 다운로드에 실패했습니다.');
      }
    } else if (activeTab === 'adoption') {
      if (filteredData.length === 0) {
        toast.error('내보낼 데이터가 없습니다.');
        return;
      }
      const headers = ['강아지', '보호소', '입양자', '연락처', '입양일', '비고'];
      const escapeCsv = (val: any) => {
        let s = String(val ?? '');
        if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
        return `"${s.replace(/"/g, '""')}"`;
      };
      const rows = filteredData.map((r: any) =>
        [
          r.dog?.name || '-',
          r.dog?.shelter?.name || '-',
          r.adopterName || '-',
          r.adopterContact || '-',
          formatDate(r.adoptionDate),
          r.notes || '',
        ]
          .map(escapeCsv)
          .join(',')
      );
      const csv = '\uFEFF' + [headers.map(escapeCsv).join(','), ...rows].join('\r\n');
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `adoption_report_${toInputDate(new Date())}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success('입양 기록 CSV를 다운로드합니다.');
    }
  };

  const filteredData = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data;
    return data.filter((item: any) => {
      if (activeTab === 'dogs') {
        const hay = [
          item.name,
          item.breed,
          item.shelter?.name,
          getDogStatusText(item.status),
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }
      if (activeTab === 'hospital') {
        const hay = [
          item.dog?.name,
          item.dog?.shelter?.name,
          item.reason,
          item.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      }
      const hay = [
        item.dog?.name,
        item.dog?.shelter?.name,
        item.adopterName,
        item.adopterContact,
        item.notes,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [data, searchQuery, activeTab]);

  const summaryCards = useMemo(() => {
    if (activeTab === 'dogs') {
      const inShelter = filteredData.filter((d) => d.status === 'IN_SHELTER').length;
      const hospital = filteredData.filter((d) => d.status === 'HOSPITAL').length;
      const adoptedOrFoster = filteredData.filter(
        (d) => d.status === 'ADOPTED' || d.status === 'FOSTER'
      ).length;
      return [
        { label: '전체', value: filteredData.length, accent: 'text-gray-900' },
        { label: '보호 중', value: inShelter, accent: 'text-korean-600' },
        { label: '병원', value: hospital, accent: 'text-orange-600' },
        { label: '임보·입양', value: adoptedOrFoster, accent: 'text-purple-600' },
      ];
    }
    if (activeTab === 'hospital') {
      const active = filteredData.filter((r) => r.recordType === '입원' && !r.returnDate).length;
      const discharged = filteredData.length - active;
      const uniqueDogs = new Set(filteredData.map((r) => r.dogId || r.dog?.id).filter(Boolean)).size;
      return [
        { label: '전체', value: filteredData.length, accent: 'text-gray-900' },
        { label: '재원 중', value: active, accent: 'text-orange-600' },
        { label: '퇴원', value: discharged, accent: 'text-emerald-600' },
        { label: '강아지', value: uniqueDogs, accent: 'text-blue-600' },
      ];
    }
    const now = new Date();
    const thisMonth = filteredData.filter((r) => {
      if (!r.adoptionDate) return false;
      const d = new Date(r.adoptionDate);
      return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
    }).length;
    const uniqueShelters = new Set(
      filteredData.map((r) => r.dog?.shelter?.name).filter(Boolean)
    ).size;
    return [
      { label: '총 입양', value: filteredData.length, accent: 'text-purple-600' },
      { label: '이번 달', value: thisMonth, accent: 'text-emerald-600' },
      { label: '보호소', value: uniqueShelters, accent: 'text-blue-600' },
    ];
  }, [activeTab, filteredData]);

  const hasFilters = Boolean(shelterFilter || startDate || endDate || searchQuery.trim());

  const tabs: { id: ReportTab; label: string; shortLabel: string; icon: any }[] = [
    { id: 'dogs', label: '강아지 보고서', shortLabel: '강아지', icon: PawPrint },
    { id: 'hospital', label: '병원 기록', shortLabel: '병원', icon: Stethoscope },
    { id: 'adoption', label: '입양 기록', shortLabel: '입양', icon: Heart },
  ];

  if (user && !canViewReports) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 px-6 text-center space-y-2">
        <BarChart3 className="w-12 h-12 mx-auto text-gray-300" />
        <h2 className="text-lg font-bold text-gray-900">접근 권한이 없습니다</h2>
        <p className="text-sm text-gray-500">보고서 페이지에 접근할 권한이 없습니다.</p>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 whitespace-nowrap">보고서</h1>
          <p className="hidden sm:block text-gray-500 text-sm mt-1">
            보호소별·기간별 데이터를 조회하고 엑셀 파일로 내보냅니다.
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => loadData()}
            disabled={isLoading}
            className="p-2 sm:p-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
            title="새로고침"
          >
            <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          </button>
          <Button
            variant="outline"
            size="sm"
            className="sm:text-sm sm:px-4 sm:py-2"
            onClick={handleExport}
            disabled={isLoading || filteredData.length === 0}
          >
            {activeTab === 'adoption' ? (
              <FileSpreadsheet className="w-4 h-4" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span className="sm:hidden">{activeTab === 'adoption' ? 'CSV' : '엑셀'}</span>
            <span className="hidden sm:inline">
              {activeTab === 'adoption' ? 'CSV 내보내기' : '엑셀 내보내기'}
            </span>
          </Button>
        </div>
      </div>

      {/* Segmented Tabs */}
      <div className="grid grid-cols-3 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setSearchQuery('');
                setActiveTab(tab.id);
              }}
              className={cn(
                'flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-2 rounded-lg text-xs sm:text-sm font-medium transition-all whitespace-nowrap',
                isActive
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-500 hover:text-gray-700'
              )}
            >
              <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
              <span className="sm:hidden">{tab.shortLabel}</span>
              <span className="hidden sm:inline">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* KPI Summary Strip */}
      <div
        className={cn(
          'grid gap-2 sm:gap-3',
          summaryCards.length === 3 ? 'grid-cols-3' : 'grid-cols-4'
        )}
      >
        {summaryCards.map((card) => (
          <div
            key={card.label}
            className="bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border border-gray-100 shadow-sm"
          >
            <p className="text-[11px] sm:text-xs font-medium text-gray-500 whitespace-nowrap truncate">
              {card.label}
            </p>
            <p className={cn('text-lg sm:text-2xl font-bold mt-0.5 sm:mt-1', card.accent)}>
              {isLoading ? '-' : card.value.toLocaleString()}
            </p>
          </div>
        ))}
      </div>

      {/* Filters Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3 sm:p-4 space-y-2.5 sm:space-y-3.5">
        {/* Top Row: Quick Date Presets + Search */}
        <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={
                activeTab === 'dogs'
                  ? '이름, 품종, 보호소, 상태 검색...'
                  : activeTab === 'hospital'
                  ? '강아지 이름, 보호소, 입원 사유 검색...'
                  : '강아지 이름, 입양자, 연락처, 보호소 검색...'
              }
              className="w-full pl-10 pr-9 py-2 sm:py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-lg"
                aria-label="검색어 지우기"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-4 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1">
            {(
              [
                { id: 'all', label: '전체' },
                { id: '7d', label: '7일' },
                { id: '30d', label: '30일' },
                { id: 'year', label: '올해' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyDatePreset(preset.id)}
                className={cn(
                  'px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-lg transition-all whitespace-nowrap',
                  datePreset === preset.id
                    ? 'bg-white text-gray-900 shadow-sm'
                    : 'text-gray-500 hover:text-gray-700'
                )}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        {/* Bottom Row: Shelter + Date Range + Query Button */}
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap gap-2 sm:gap-3 items-end pt-2 border-t border-gray-100">
          {activeTab === 'dogs' && (
            <div className="col-span-2 lg:col-span-1 lg:min-w-[180px]">
              <label className="block text-[11px] sm:text-xs font-medium text-gray-500 mb-1">보호소</label>
              <select
                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-base sm:text-sm text-gray-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                value={shelterFilter}
                onChange={(e) => setShelterFilter(e.target.value)}
              >
                <option value="">전체 보호소</option>
                {shelters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-[11px] sm:text-xs font-medium text-gray-500 mb-1">시작일</label>
            <input
              type="date"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 sm:px-3 py-2 text-sm text-gray-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={startDate}
              onChange={(e) => {
                setDatePreset('all');
                setStartDate(e.target.value);
              }}
            />
          </div>

          <div>
            <label className="block text-[11px] sm:text-xs font-medium text-gray-500 mb-1">종료일</label>
            <input
              type="date"
              className="w-full bg-gray-50 border border-gray-200 rounded-xl px-2.5 sm:px-3 py-2 text-sm text-gray-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={endDate}
              onChange={(e) => {
                setDatePreset('all');
                setEndDate(e.target.value);
              }}
            />
          </div>

          <div className="col-span-2 lg:col-span-1 flex items-center gap-2">
            <Button size="sm" onClick={() => loadData()} className="flex-1 lg:flex-none min-h-[38px]">
              조회 적용
            </Button>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="min-h-[38px] px-3 py-2 rounded-xl border border-gray-200 text-xs font-medium text-gray-600 hover:bg-gray-50 inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                초기화
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Content Area */}
      {isLoading ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center py-20">
          <LoadingSpinner size="lg" text="보고서 불러오는 중..." />
        </div>
      ) : loadError ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-3">
            <AlertCircle className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-gray-900 mb-1">데이터 조회 실패</p>
          <p className="text-xs text-gray-500 mb-4">{loadError}</p>
          <Button size="sm" onClick={() => loadData()}>
            <RefreshCw className="w-4 h-4" />
            다시 시도
          </Button>
        </div>
      ) : filteredData.length === 0 ? (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 text-center py-16 px-4 text-gray-400">
          <BarChart3 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm text-gray-500">
            {hasFilters ? '조건에 맞는 보고서 데이터가 없습니다.' : '조회된 데이터가 없습니다.'}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 text-xs font-medium text-korean-600 hover:underline"
            >
              필터 초기화
            </button>
          )}
        </div>
      ) : (
        <>
          {/* Mobile Card List */}
          <div className="sm:hidden space-y-3">
            <div className="flex items-center justify-between px-1 text-xs text-gray-500">
              <span>
                총 <strong className="text-gray-900">{filteredData.length}</strong>건
              </span>
            </div>

            {activeTab === 'dogs' &&
              filteredData.map((dog: any) => (
                <div
                  key={dog.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{dog.name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {dog.breed || '품종 미상'} · {getGenderText(dog.gender)}
                        {dog.age != null ? ` · ${dog.age}살` : ''}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap',
                        getDogStatusColor(dog.status)
                      )}
                    >
                      {getDogStatusText(dog.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-gray-50 text-xs text-gray-500">
                    <span className="inline-flex items-center gap-1">
                      <Building2 className="w-3.5 h-3.5 text-gray-400" />
                      {dog.shelter?.name || '보호소 미지정'}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-gray-400" />
                      입소 {formatDate(dog.arrivalDate)}
                    </span>
                  </div>
                </div>
              ))}

            {activeTab === 'hospital' &&
              filteredData.map((r: any) => {
                const isInpatientActive = r.recordType === '입원' && !r.returnDate;
                return (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{r.dog?.name || '-'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {r.dog?.shelter?.name || '보호소 미지정'}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-xs px-2.5 py-0.5 rounded-full font-medium whitespace-nowrap',
                        r.returnDate
                          ? 'bg-emerald-50 text-emerald-700'
                          : isInpatientActive
                          ? 'bg-orange-50 text-orange-700'
                          : 'bg-gray-100 text-gray-600'
                      )}
                    >
                      {r.returnDate ? '퇴원 완료' : isInpatientActive ? '재원 중' : (r.recordType || '진료')}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-gray-50 text-xs">
                    <div>
                      <span className="text-gray-400 block">입원일</span>
                      <span className="font-medium text-orange-600">{formatDate(r.hospitalDate)}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 block">퇴원일</span>
                      <span className="font-medium text-emerald-600">
                        {r.returnDate ? formatDate(r.returnDate) : isInpatientActive ? '재원 중' : '-'}
                      </span>
                    </div>
                  </div>
                  {(r.reason || r.notes) && (
                    <div className="pt-2 border-t border-gray-50 space-y-1 text-xs">
                      {r.reason && <p className="text-gray-700">사유: {r.reason}</p>}
                      {r.notes && <p className="text-gray-400">비고: {r.notes}</p>}
                    </div>
                  )}
                </div>
                );
              })}

            {activeTab === 'adoption' &&
              filteredData.map((r: any) => (
                <div
                  key={r.id}
                  className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-gray-900">{r.dog?.name || '-'}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {r.dog?.shelter?.name || '보호소 미지정'}
                      </p>
                    </div>
                    <span className="text-xs px-2.5 py-0.5 rounded-full font-medium bg-purple-50 text-purple-700 whitespace-nowrap">
                      {formatDate(r.adoptionDate)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-gray-50 text-xs text-gray-600">
                    <span className="font-medium text-purple-700">입양자: {r.adopterName}</span>
                    {r.adopterContact && (
                      <span className="inline-flex items-center gap-1 text-gray-500">
                        <Phone className="w-3.5 h-3.5 text-gray-400" />
                        {r.adopterContact}
                      </span>
                    )}
                  </div>
                  {r.notes && (
                    <p className="text-xs text-gray-400 pt-1 border-t border-gray-50">{r.notes}</p>
                  )}
                </div>
              ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden sm:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between text-xs text-gray-500 bg-gray-50/40">
              <span>
                조회 결과 <strong className="text-gray-900">{filteredData.length}</strong>건
              </span>
              {(startDate || endDate) && (
                <span>
                  기간: {startDate || '처음'} ~ {endDate || '오늘'}
                </span>
              )}
            </div>
            <div className="overflow-x-auto">
              {activeTab === 'dogs' && (
                <table className="w-full">
                  <thead className="bg-gray-50/80 border-b border-gray-100">
                    <tr>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">이름</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">품종</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">성별</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">나이</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">보호소</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">상태</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">입소일</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredData.map((dog: any) => (
                      <tr key={dog.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="px-5 py-3.5 text-sm font-medium text-gray-900">{dog.name}</td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">{dog.breed || '-'}</td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">{getGenderText(dog.gender)}</td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">
                          {dog.age != null ? `${dog.age}살` : '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">
                          {dog.shelter?.name || '-'}
                        </td>
                        <td className="px-5 py-3.5 whitespace-nowrap">
                          <span
                            className={cn(
                              'text-xs px-2.5 py-0.5 rounded-full font-medium',
                              getDogStatusColor(dog.status)
                            )}
                          >
                            {getDogStatusText(dog.status)}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-gray-500 whitespace-nowrap">
                          {formatDate(dog.arrivalDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'hospital' && (
                <table className="w-full">
                  <thead className="bg-gray-50/80 border-b border-gray-100">
                    <tr>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">강아지</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">보호소</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">입원일</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">퇴원일</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">사유</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredData.map((r: any) => (
                      <tr key={r.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                          {r.dog?.name || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">
                          {r.dog?.shelter?.name || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-orange-600 whitespace-nowrap">
                          {formatDate(r.hospitalDate)}
                        </td>
                        <td className="px-5 py-3.5 text-sm whitespace-nowrap">
                          {r.returnDate ? (
                            <span className="text-emerald-600">{formatDate(r.returnDate)}</span>
                          ) : r.recordType === '입원' ? (
                            <span className="text-xs px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 font-medium">
                              재원 중
                            </span>
                          ) : (
                            <span className="text-gray-400">-</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-600">{r.reason || '-'}</td>
                        <td className="px-5 py-3.5 text-sm text-gray-400">{r.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {activeTab === 'adoption' && (
                <table className="w-full">
                  <thead className="bg-gray-50/80 border-b border-gray-100">
                    <tr>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">강아지</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">보호소</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">입양자</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">연락처</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">입양일</th>
                      <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">비고</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filteredData.map((r: any) => (
                      <tr key={r.id} className="hover:bg-gray-50/70 transition-colors">
                        <td className="px-5 py-3.5 text-sm font-medium text-gray-900">
                          {r.dog?.name || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-500">
                          {r.dog?.shelter?.name || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-purple-700 font-medium">
                          {r.adopterName}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-500 whitespace-nowrap">
                          {r.adopterContact || '-'}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-600 whitespace-nowrap">
                          {formatDate(r.adoptionDate)}
                        </td>
                        <td className="px-5 py-3.5 text-sm text-gray-400">{r.notes || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
