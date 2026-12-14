'use client';

import React from 'react';
import { cn } from '@/lib/utils';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  title: string;
  value: number | string;
  icon: LucideIcon;
  color?: 'blue' | 'green' | 'orange' | 'red' | 'purple' | 'teal';
  change?: number;
  subtitle?: string;
}

const colorClasses = {
  blue: {
    bg: 'bg-blue-50',
    icon: 'bg-blue-500 text-white',
    value: 'text-blue-700',
  },
  green: {
    bg: 'bg-green-50',
    icon: 'bg-green-500 text-white',
    value: 'text-green-700',
  },
  orange: {
    bg: 'bg-orange-50',
    icon: 'bg-orange-500 text-white',
    value: 'text-orange-700',
  },
  red: {
    bg: 'bg-red-50',
    icon: 'bg-red-500 text-white',
    value: 'text-red-700',
  },
  purple: {
    bg: 'bg-purple-50',
    icon: 'bg-purple-500 text-white',
    value: 'text-purple-700',
  },
  teal: {
    bg: 'bg-teal-50',
    icon: 'bg-teal-500 text-white',
    value: 'text-teal-700',
  },
};

export default function StatCard({ title, value, icon: Icon, color = 'blue', change, subtitle }: StatCardProps) {
  const colors = colorClasses[color];

  return (
    <div className={cn(
      'rounded-2xl p-4 sm:p-5 border border-white/80 shadow-sm transition-all duration-200',
      'hover:shadow-md hover:-translate-y-0.5',
      colors.bg
    )}>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs sm:text-sm font-medium text-gray-500 mb-1.5 truncate">{title}</p>
          <p className={cn('text-2xl sm:text-3xl font-bold leading-tight', colors.value)}>{value}</p>
          {subtitle && <p className="text-xs text-gray-400 mt-1 truncate">{subtitle}</p>}
          {change !== undefined && (
            <p className={cn(
              'text-xs mt-1.5 font-medium',
              change >= 0 ? 'text-green-600' : 'text-red-600'
            )}>
              {change >= 0 ? '+' : ''}{change}% 이번 달
            </p>
          )}
        </div>
        <div className={cn('w-9 h-9 sm:w-11 sm:h-11 rounded-xl flex items-center justify-center shadow-sm flex-shrink-0', colors.icon)}>
          <Icon className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </div>
    </div>
  );
}
