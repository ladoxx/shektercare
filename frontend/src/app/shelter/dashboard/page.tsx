'use client';

import React, { useEffect, useState } from 'react';
import { dashboardApi } from '@/lib/api';
import { DashboardStats } from '@/types';
import StatCard from '@/components/shelter/StatCard';
import { Building2, PawPrint, Stethoscope, DoorOpen, DoorClosed, Heart } from 'lucide-react';
import { getDogStatusText, getDogStatusColor, formatDate } from '@/lib/utils';
import { cn } from '@/lib/utils';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import Link from 'next/link';

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    dashboardApi.getStats()
      .then(setStats)
      .catch(console.error)
      .finally(() => setIsLoading(false));
  }, []);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" text="로딩 중..." />
      </div>
    );
  }

  if (!stats) return null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">대시보드</h1>
        <p className="text-gray-500 text-sm mt-1">전체 보호소 현황을 한눈에 확인하세요</p>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <Link href="/shelter/shelters"><StatCard title="전체 보호소" value={stats.totalShelters} icon={Building2} color="blue" /></Link>
        <Link href="/shelter/dogs"><StatCard title="전체 강아지" value={stats.totalDogs} icon={PawPrint} color="green" /></Link>
        <Link href="/shelter/hospital"><StatCard title="병원 중" value={stats.hospitalDogs} icon={Stethoscope} color="orange" /></Link>
        <Link href="/shelter/shelters"><StatCard title="빈 케이지" value={stats.emptyCages} icon={DoorOpen} color="teal" /></Link>
        <Link href="/shelter/shelters"><StatCard title="사용 중 케이지" value={stats.occupiedCages} icon={DoorClosed} color="purple" /></Link>
        <Link href="/shelter/adoption"><StatCard title="입양 완료" value={stats.adoptedDogs} icon={Heart} color="red" /></Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Dogs */}
        <div className="lg:col-span-2 bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">최근 등록 강아지</h2>
            <Link href="/shelter/dogs" className="text-xs text-korean-600 hover:underline">전체 보기</Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">이름</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">품종</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">보호소</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">상태</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">등록자</th>
                  <th className="text-left px-6 py-3 text-xs font-medium text-gray-500">입소일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {stats.recentDogs.slice(0, 8).map(dog => (
                  <tr key={dog.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-3 text-sm font-medium text-gray-900">{dog.name}</td>
                    <td className="px-6 py-3 text-sm text-gray-500">{dog.breed || '-'}</td>
                    <td className="px-6 py-3 text-sm text-gray-500">{dog.shelter?.name || '-'}</td>
                    <td className="px-6 py-3">
                      <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', getDogStatusColor(dog.status))}>
                        {getDogStatusText(dog.status)}
                      </span>
                    </td>
                    <td className="px-6 py-3 text-xs text-gray-500">{dog.statusLogs?.[0]?.user?.name || '-'}</td>
                    <td className="px-6 py-3 text-xs text-gray-400">{formatDate(dog.arrivalDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Recent Activity */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
          <div className="px-6 py-4 border-b border-gray-50">
            <h2 className="font-semibold text-gray-900">최근 활동</h2>
          </div>
          <div className="px-6 py-3 space-y-3 max-h-80 overflow-y-auto">
            {stats.recentLogs.slice(0, 10).map(log => (
              <div key={log.id} className="flex items-start gap-3">
                <div className="w-2 h-2 rounded-full bg-korean-500 mt-2 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-sm text-gray-700">
                    <span className="font-medium">{log.dog?.name || '?'}</span>
                    {' · '}
                    <span className={cn('text-xs px-1.5 py-0.5 rounded-full', getDogStatusColor(log.status))}>
                      {getDogStatusText(log.status)}
                    </span>
                  </p>
                  {log.notes && <p className="text-xs text-gray-500 mt-0.5">{log.notes}</p>}
                  <p className="text-xs text-gray-400 mt-0.5">
                    {log.user?.name && <span className="text-gray-500 font-medium">{log.user.name} · </span>}
                    {formatDate(log.createdAt)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Shelter Summary */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
        <div className="px-6 py-4 border-b border-gray-50">
          <h2 className="font-semibold text-gray-900">보호소별 현황</h2>
        </div>
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {stats.shelterSummary.map(shelter => (
            <Link key={shelter.id} href={`/shelter/shelters/${shelter.id}`} className="block">
              <div className="border border-gray-200 rounded-xl p-4 hover:border-korean-300 hover:bg-korean-50 transition-all">
                <h3 className="font-semibold text-gray-900 mb-3">{shelter.name}</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <p className="text-gray-500 text-xs">강아지</p>
                    <p className="font-bold text-gray-900">{shelter.totalDogs}마리</p>
                  </div>
                  <div>
                    <p className="text-gray-500 text-xs">케이지</p>
                    <p className="font-bold text-gray-900">{shelter.occupiedCages}/{shelter.totalCages}</p>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-gray-500">점유율</span>
                    <span className="font-medium text-gray-900">{shelter.occupancyRate}%</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded-full h-1.5">
                    <div
                      className="bg-korean-500 h-1.5 rounded-full transition-all"
                      style={{ width: `${shelter.occupancyRate}%` }}
                    />
                  </div>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
