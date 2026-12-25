'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { dashboardApi } from '@/lib/api';
import { usePermissions } from '@/hooks/usePermission';
import StatCard from '@/components/shelter/StatCard';
import DogModal from '@/components/shelter/DogModal';
import {
  Building2,
  ChevronRight,
  ExternalLink,
  HandHeart,
  Heart,
  PawPrint,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
} from 'lucide-react';
import { getDogStatusText, getDogStatusColor, formatDate, cn } from '@/lib/utils';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Button from '@/components/ui/Button';
import Link from 'next/link';
import toast from 'react-hot-toast';

export default function DashboardPage() {
  const perms = usePermissions(['adopt_portal_view', 'cage_view', 'dog_view', 'hospital_view', 'adoption_view']);
  const canViewPortal = perms.adopt_portal_view;
  const [stats, setStats] = useState<any | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [selectedDogId, setSelectedDogId] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const data = await dashboardApi.getStats();
      setStats(data);
    } catch {
      setLoadError(true);
      toast.error('대시보드 데이터를 불러오지 못했습니다.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  if (isLoading && !stats) {
    return (
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-7 w-32 rounded-lg animate-shimmer" />
            <div className="h-4 w-52 rounded-lg animate-shimmer" />
          </div>
          <div className="h-10 w-10 rounded-xl animate-shimmer" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-white rounded-2xl border border-gray-100 p-4 space-y-3">
              <div className="h-4 w-16 rounded animate-shimmer" />
              <div className="h-7 w-12 rounded animate-shimmer" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
            <div className="h-5 w-36 rounded animate-shimmer" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 w-full rounded-xl animate-shimmer" />
            ))}
          </div>
          <div className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3">
            <div className="h-5 w-28 rounded animate-shimmer" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-12 w-full rounded-xl animate-shimmer" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (loadError && !stats) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-16 px-6 text-center space-y-3">
        <p className="text-sm text-gray-500">대시보드 데이터를 불러오지 못했습니다.</p>
        <Button size="sm" onClick={loadStats}>
          다시 시도
        </Button>
      </div>
    );
  }

  if (!stats) return null;

  const recentDogs = stats.recentDogs || [];
  const recentLogs = stats.recentLogs || [];
  const shelterSummary = stats.shelterSummary || [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">대시보드</h1>
          <p className="text-gray-500 text-sm mt-1">전체 보호소 현황을 한눈에 확인하세요</p>
        </div>
        <button
          type="button"
          onClick={loadStats}
          disabled={isLoading}
          aria-label="새로고침"
          className="p-2.5 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 text-gray-600 transition-colors disabled:opacity-50"
        >
          <RefreshCw className={cn('w-4 h-4', isLoading && 'animate-spin')} />
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        {perms.cage_view ? (
          <Link href="/shelter/shelters" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 0 }}>
            <StatCard title="전체 보호소" value={stats.totalShelters} icon={Building2} color="blue" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 0 }}>
            <StatCard title="전체 보호소" value={stats.totalShelters} icon={Building2} color="blue" />
          </div>
        )}
        {perms.dog_view ? (
          <Link href="/shelter/dogs" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 1 }}>
            <StatCard title="전체 강아지" value={stats.totalDogs} icon={PawPrint} color="green" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 1 }}>
            <StatCard title="전체 강아지" value={stats.totalDogs} icon={PawPrint} color="green" />
          </div>
        )}
        {perms.dog_view ? (
          <Link href="/shelter/dogs" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 2 }}>
            <StatCard title="보호 중" value={stats.inShelterDogs ?? 0} icon={ShieldCheck} color="teal" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 2 }}>
            <StatCard title="보호 중" value={stats.inShelterDogs ?? 0} icon={ShieldCheck} color="teal" />
          </div>
        )}
        {perms.hospital_view ? (
          <Link href="/shelter/hospital" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 3 }}>
            <StatCard title="병원 중" value={stats.hospitalDogs} icon={Stethoscope} color="orange" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 3 }}>
            <StatCard title="병원 중" value={stats.hospitalDogs} icon={Stethoscope} color="orange" />
          </div>
        )}
        {perms.adoption_view ? (
          <Link href="/shelter/adoption" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 4 }}>
            <StatCard title="임시 보호" value={stats.fosterDogs ?? 0} icon={HandHeart} color="purple" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 4 }}>
            <StatCard title="임시 보호" value={stats.fosterDogs ?? 0} icon={HandHeart} color="purple" />
          </div>
        )}
        {perms.adoption_view ? (
          <Link href="/shelter/adoption" className="animate-stagger-item hover:-translate-y-0.5 transition-transform" style={{ ['--stagger' as any]: 5 }}>
            <StatCard title="입양 완료" value={stats.adoptedDogs} icon={Heart} color="red" />
          </Link>
        ) : (
          <div className="animate-stagger-item" style={{ ['--stagger' as any]: 5 }}>
            <StatCard title="입양 완료" value={stats.adoptedDogs} icon={Heart} color="red" />
          </div>
        )}
      </div>

      {/* CARE ADOPT Portal Summary Banner */}
      {stats.adoptPortal && (
        <div className="bg-[#efedf8] border border-[#2d3082]/15 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="space-y-1.5">
            <p className="text-xs font-extrabold tracking-wider text-[#2d3082]">
              CARE ADOPT · 공개 입양 포털
            </p>
            <div className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-2 sm:gap-5 text-xs sm:text-sm">
              <div className="bg-white/70 sm:bg-transparent rounded-xl px-2.5 py-1.5 sm:p-0 text-center sm:text-left">
                <span className="text-gray-600 block sm:inline">공개 프로필 </span>
                <strong className="text-[#2d3082] text-sm sm:text-base">
                  {stats.adoptPortal.activeAnimals}
                </strong>
              </div>
              <div className="bg-white/70 sm:bg-transparent rounded-xl px-2.5 py-1.5 sm:p-0 text-center sm:text-left">
                <span className="text-gray-600 block sm:inline">신규 신청 </span>
                <strong
                  className={cn(
                    'text-sm sm:text-base',
                    stats.adoptPortal.pendingApplications > 0 ? 'text-[#a33c32]' : 'text-[#2d3082]'
                  )}
                >
                  {stats.adoptPortal.pendingApplications}
                </strong>
              </div>
              <div className="bg-white/70 sm:bg-transparent rounded-xl px-2.5 py-1.5 sm:p-0 text-center sm:text-left">
                <span className="text-gray-600 block sm:inline">오늘·지연 일정 </span>
                <strong
                  className={cn(
                    'text-sm sm:text-base',
                    stats.adoptPortal.dueTasks > 0 ? 'text-orange-600' : 'text-[#2d3082]'
                  )}
                >
                  {stats.adoptPortal.dueTasks}
                </strong>
              </div>
            </div>
          </div>
          <div className={cn('grid gap-2 sm:flex', canViewPortal ? 'grid-cols-2' : 'grid-cols-1')}>
            <Link
              href="/adopt"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 sm:py-2 rounded-xl bg-white border border-[#2d3082]/25 text-xs sm:text-sm font-bold text-[#2d3082] hover:bg-white/80 transition"
            >
              공개 페이지 <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {canViewPortal && (
              <Link
                href="/shelter/adopt-portal"
                className="inline-flex items-center justify-center gap-1 px-3.5 py-2.5 sm:py-2 rounded-xl bg-[#2d3082] text-xs sm:text-sm font-bold text-white hover:brightness-95 transition"
              >
                포털 관리 →
              </Link>
            )}
          </div>
        </div>
      )}

      {/* Recent Dogs + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Dogs */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-gray-100 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">최근 등록 강아지</h2>
            {perms.dog_view && (
              <Link href="/shelter/dogs" className="text-xs font-medium text-korean-600 hover:underline">
                전체 보기 →
              </Link>
            )}
          </div>

          {recentDogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              최근 등록된 강아지가 없습니다.
            </div>
          ) : (
            <>
              {/* Mobile Card List (ZERO horizontal overflow) */}
              <div className="sm:hidden divide-y divide-gray-100">
                {recentDogs.slice(0, 8).map((dog: any) => (
                  <button
                    key={dog.id}
                    type="button"
                    onClick={() => setSelectedDogId(dog.id)}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-gray-50 transition-colors"
                  >
                    {dog.photo ? (
                      <img
                        src={dog.photo}
                        alt={dog.name}
                        className="w-10 h-10 rounded-full object-cover flex-shrink-0"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-korean-50 text-korean-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                        {dog.name?.[0]}
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-gray-900 truncate">
                          {dog.name}
                        </span>
                        <span
                          className={cn(
                            'text-[11px] px-2 py-0.5 rounded-full font-medium flex-shrink-0',
                            getDogStatusColor(dog.status)
                          )}
                        >
                          {getDogStatusText(dog.status)}
                        </span>
                      </div>
                      <p className="text-xs text-gray-500 truncate mt-0.5">
                        {dog.breed || '믹스'} · {dog.shelter?.name || '-'} · {formatDate(dog.arrivalDate)}
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-gray-300 flex-shrink-0" />
                  </button>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden sm:block overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50/80">
                    <tr>
                      <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">강아지</th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">품종</th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">보호소</th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">상태</th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 hidden md:table-cell">등록자</th>
                      <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">입소일</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {recentDogs.slice(0, 8).map((dog: any) => (
                      <tr
                        key={dog.id}
                        onClick={() => setSelectedDogId(dog.id)}
                        className="hover:bg-korean-50/40 cursor-pointer transition-colors"
                      >
                        <td className="px-5 py-3">
                          <div className="flex items-center gap-2.5">
                            {dog.photo ? (
                              <img
                                src={dog.photo}
                                alt={dog.name}
                                className="w-8 h-8 rounded-full object-cover flex-shrink-0"
                              />
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-korean-50 text-korean-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                                {dog.name?.[0]}
                              </div>
                            )}
                            <span className="text-sm font-medium text-gray-900">{dog.name}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-sm text-gray-500">{dog.breed || '-'}</td>
                        <td className="px-4 py-3 text-sm text-gray-500">{dog.shelter?.name || '-'}</td>
                        <td className="px-4 py-3">
                          <span
                            className={cn(
                              'text-xs px-2 py-0.5 rounded-full font-medium',
                              getDogStatusColor(dog.status)
                            )}
                          >
                            {getDogStatusText(dog.status)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-500 hidden md:table-cell">
                          {dog.statusLogs?.[0]?.user?.name || '-'}
                        </td>
                        <td className="px-4 py-3 text-xs text-gray-400">
                          {formatDate(dog.arrivalDate)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-gray-100">
            <h2 className="font-semibold text-gray-900">최근 활동</h2>
          </div>
          {recentLogs.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              최근 활동 내역이 없습니다.
            </div>
          ) : (
            <div className="px-4 sm:px-6 py-3 space-y-3 max-h-[380px] overflow-y-auto">
              {recentLogs.slice(0, 10).map((log: any) => (
                <div key={log.id} className="flex items-start gap-3">
                  <div className="w-2 h-2 rounded-full bg-korean-500 mt-2 flex-shrink-0" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-700 flex items-center gap-1.5 flex-wrap">
                      <span className="font-medium text-gray-900">{log.dog?.name || '?'}</span>
                      <span
                        className={cn(
                          'text-[11px] px-1.5 py-0.5 rounded-full font-medium',
                          getDogStatusColor(log.status)
                        )}
                      >
                        {getDogStatusText(log.status)}
                      </span>
                    </p>
                    {log.notes && (
                      <p className="text-xs text-gray-500 mt-0.5 break-words">{log.notes}</p>
                    )}
                    <p className="text-xs text-gray-400 mt-0.5">
                      {log.user?.name && (
                        <span className="text-gray-500 font-medium">{log.user.name} · </span>
                      )}
                      {formatDate(log.createdAt)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Shelter Summary */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-gray-100">
          <h2 className="font-semibold text-gray-900">보호소별 현황</h2>
        </div>
        {shelterSummary.length === 0 ? (
          <div className="py-10 text-center text-sm text-gray-400">등록된 보호소가 없습니다.</div>
        ) : (
          <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {shelterSummary.map((shelter: any) => {
              const cardContent = (
                <div className={cn(
                  'border border-gray-200 rounded-xl p-4 transition-all',
                  perms.cage_view && 'hover:border-korean-300 hover:bg-korean-50/40'
                )}>
                  <div className="flex items-center justify-between gap-2 mb-3">
                    <h3 className="font-semibold text-gray-900 truncate">{shelter.name}</h3>
                    <span className="inline-flex items-center gap-0.5 text-sm font-bold text-korean-700 flex-shrink-0">
                      {shelter.totalDogs}마리
                      {perms.cage_view && (
                        <ChevronRight className="w-4 h-4 text-gray-400 group-hover:translate-x-0.5 transition-transform" />
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center">
                    <div className="bg-green-50 rounded-lg py-1.5 px-1">
                      <p className="text-sm font-bold text-green-700">
                        {shelter.inShelterDogs ?? 0}
                      </p>
                      <p className="text-[11px] text-green-600">보호 중</p>
                    </div>
                    <div className="bg-orange-50 rounded-lg py-1.5 px-1">
                      <p className="text-sm font-bold text-orange-700">{shelter.hospitalDogs ?? 0}</p>
                      <p className="text-[11px] text-orange-600">병원</p>
                    </div>
                    <div className="bg-blue-50 rounded-lg py-1.5 px-1">
                      <p className="text-sm font-bold text-blue-700">{shelter.fosterDogs ?? 0}</p>
                      <p className="text-[11px] text-blue-600">임보</p>
                    </div>
                    <div className="bg-purple-50 rounded-lg py-1.5 px-1">
                      <p className="text-sm font-bold text-purple-700">{shelter.adoptedDogs ?? 0}</p>
                      <p className="text-[11px] text-purple-600">입양</p>
                    </div>
                  </div>
                </div>
              );

              return perms.cage_view ? (
                <Link key={shelter.id} href={`/shelter/shelters/${shelter.id}`} className="block group">
                  {cardContent}
                </Link>
              ) : (
                <div key={shelter.id} className="block">
                  {cardContent}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Dog Detail Modal on click */}
      {selectedDogId && (
        <DogModal
          dogId={selectedDogId}
          isOpen={Boolean(selectedDogId)}
          onClose={() => setSelectedDogId(null)}
          onUpdate={loadStats}
        />
      )}
    </div>
  );
}
