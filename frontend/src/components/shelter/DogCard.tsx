'use client';

import React from 'react';
import { PawPrint } from 'lucide-react';
import { Dog } from '@/types';
import { cn, getDogStatusText, getDogStatusColor, getGenderText } from '@/lib/utils';

interface DogCardProps {
  dog: Dog;
  onClick?: () => void;
  compact?: boolean;
  twoPerCage?: boolean;
}

function getUploadsBase(): string {
  if (typeof window !== 'undefined') {
    return `${window.location.protocol}//${window.location.hostname}:3001`;
  }
  return (process.env.NEXT_PUBLIC_UPLOADS_URL || 'http://localhost:3001/uploads').replace('/uploads', '');
}

export default function DogCard({ dog, onClick, compact = false, twoPerCage = false }: DogCardProps) {
  const photoUrl = dog.photo
    ? (dog.photo.startsWith('http') ? dog.photo : `${getUploadsBase()}${dog.photo}`)
    : null;

  if (compact) {
    const avatarSize = twoPerCage ? 'w-7 h-7' : 'w-9 h-9';
    const iconSize = twoPerCage ? 'w-3 h-3' : 'w-4 h-4';
    return (
      <div className="flex flex-col items-center gap-0.5 text-center">
        <div className={cn('rounded-full bg-gray-200 overflow-hidden flex-shrink-0', avatarSize)}>
          {photoUrl ? (
            <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover object-center" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-green-100">
              <PawPrint className={cn('text-green-600', iconSize)} />
            </div>
          )}
        </div>
        <p className={cn(
          'font-semibold text-gray-900 w-full break-words line-clamp-1 leading-tight text-center',
          twoPerCage ? 'text-[9px]' : 'text-xs'
        )}>
          {dog.name}
        </p>
      </div>
    );
  }

  return (
    <button
      onClick={onClick}
      className="w-full text-left p-2 hover:bg-green-50 rounded-lg transition-colors group"
    >
      <div className="flex items-center gap-2">
        <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
          {photoUrl ? (
            <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover object-center" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-green-100">
              <PawPrint className="w-5 h-5 text-green-600" />
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-gray-900 truncate">{dog.name}</p>
          <p className="text-xs text-gray-500 truncate">
            {dog.breed || '믹스'} · {dog.age ? `${dog.age}살` : '?'} · {getGenderText(dog.gender)}
          </p>
        </div>
        <span className={cn(
          'text-xs px-2 py-0.5 rounded-full font-medium flex-shrink-0',
          getDogStatusColor(dog.status)
        )}>
          {getDogStatusText(dog.status)}
        </span>
      </div>
    </button>
  );
}
