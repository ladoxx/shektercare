'use client';

import React, { useEffect, useState } from 'react';
import { cagesApi } from '@/lib/api';
import { Cage } from '@/types';
import { cn } from '@/lib/utils';
import DogCard from './DogCard';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { PawPrint } from 'lucide-react';

interface CageGridProps {
  sectionId: string;
  onCageClick: (cage: Cage) => void;
}

export default function CageGrid({ sectionId, onCageClick }: CageGridProps) {
  const [cages, setCages] = useState<Cage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filter, setFilter] = useState<string>('ALL');

  const loadCages = async () => {
    try {
      setIsLoading(true);
      const data = await cagesApi.getBySection(sectionId);
      setCages(data);
    } catch (error) {
      console.error('Failed to load cages:', error);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCages();
  }, [sectionId]);

  const filteredCages = filter === 'ALL'
    ? cages
    : cages.filter(c => c.status === filter);

  const stats = {
    total: cages.length,
    occupied: cages.filter(c => c.status === 'OCCUPIED').length,
    empty: cages.filter(c => c.status === 'EMPTY').length,
    hospital: cages.filter(c => c.status === 'HOSPITAL').length,
  };

  const statusFilters = [
    { value: 'ALL', label: '전체', count: stats.total, color: 'text-gray-600' },
    { value: 'OCCUPIED', label: '사용 중', count: stats.occupied, color: 'text-green-600' },
    { value: 'EMPTY', label: '비어있음', count: stats.empty, color: 'text-gray-400' },
    { value: 'HOSPITAL', label: '병원', count: stats.hospital, color: 'text-orange-500' },
    { value: 'CLEANING', label: '청소', count: cages.filter(c => c.status === 'CLEANING').length, color: 'text-blue-500' },
    { value: 'MAINTENANCE', label: '수리', count: cages.filter(c => c.status === 'MAINTENANCE').length, color: 'text-red-500' },
  ];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" text="케이지 로딩 중..." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Stats bar */}
      <div className="flex flex-wrap gap-2 bg-gray-50 rounded-xl p-3">
        {statusFilters.map(sf => (
          <button
            key={sf.value}
            onClick={() => setFilter(sf.value)}
            className={cn(
              'flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all',
              filter === sf.value
                ? 'bg-white shadow-sm text-gray-900'
                : 'text-gray-500 hover:text-gray-700 hover:bg-white/50'
            )}
          >
            <span className={sf.color}>{sf.count}</span>
            <span>{sf.label}</span>
          </button>
        ))}
      </div>

      {/* Cage Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 sm:gap-2">
        {filteredCages.map(cage => (
          <CageTile
            key={cage.id}
            cage={cage}
            onClick={() => onCageClick(cage)}
          />
        ))}
      </div>

      {filteredCages.length === 0 && (
        <div className="text-center py-10 text-gray-400">
          <PawPrint className="w-10 h-10 mx-auto mb-2 opacity-30" />
          <p className="text-sm">해당 조건의 케이지가 없습니다.</p>
        </div>
      )}
    </div>
  );
}

function CageTile({ cage, onClick }: { cage: Cage; onClick: () => void }) {
  const dogs = cage.dogs ?? (cage.dog ? [cage.dog] : []);
  const isOccupied = cage.status === 'OCCUPIED';
  const capacity = cage.capacity ?? 1;

  const borderColors: Record<string, string> = {
    EMPTY: 'border-gray-200 hover:border-gray-400',
    OCCUPIED: 'border-green-400 hover:border-green-600',
    HOSPITAL: 'border-orange-400 hover:border-orange-600',
    CLEANING: 'border-blue-400 hover:border-blue-600',
    MAINTENANCE: 'border-red-400 hover:border-red-600',
  };

  const bgColors: Record<string, string> = {
    EMPTY: 'bg-white hover:bg-gray-50',
    OCCUPIED: 'bg-green-50 hover:bg-green-100',
    HOSPITAL: 'bg-orange-50 hover:bg-orange-100',
    CLEANING: 'bg-blue-50 hover:bg-blue-100',
    MAINTENANCE: 'bg-red-50 hover:bg-red-100',
  };

  return (
    <button
      onClick={onClick}
      className={cn(
        'border-2 rounded-xl p-2 transition-all duration-150 flex flex-col items-center',
        'hover:shadow-md hover:-translate-y-0.5 cursor-pointer min-h-[72px]',
        borderColors[cage.status] || 'border-gray-200',
        bgColors[cage.status] || 'bg-white',
      )}
    >
      {/* Cage number + capacity badge */}
      <div className="flex items-center justify-between w-full mb-1">
        <span className="text-xs font-bold text-gray-500">#{cage.number}</span>
        {capacity > 1 && (
          <span className={cn(
            'text-[9px] font-bold px-1 rounded',
            dogs.length >= capacity ? 'bg-red-100 text-red-500' : 'bg-green-100 text-green-600'
          )}>
            {dogs.length}/{capacity}
          </span>
        )}
      </div>

      {isOccupied && dogs.length > 0 ? (
        <div className={cn('flex w-full gap-1', dogs.length > 1 ? 'justify-center' : 'items-center')}>
          {dogs.map(dog => (
            <div key={dog.id} className={dogs.length > 1 ? 'flex-1 min-w-0' : 'w-full'}>
              <DogCard dog={dog as any} compact twoPerCage={dogs.length > 1} />
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-center flex-1">
          {cage.status === 'EMPTY' && (
            <span className="text-xs text-gray-300">빈 케이지</span>
          )}
          {cage.status === 'HOSPITAL' && (
            <span className="text-xs text-orange-400">병원</span>
          )}
          {cage.status === 'CLEANING' && (
            <span className="text-xs text-blue-400">청소 중</span>
          )}
          {cage.status === 'MAINTENANCE' && (
            <span className="text-xs text-red-400">수리 중</span>
          )}
        </div>
      )}
    </button>
  );
}
