'use client';

import React from 'react';
import { PawPrint } from 'lucide-react';
import { Dog } from '@/types';
import { cn, getDogStatusText, getDogStatusColor, getGenderText } from '@/lib/utils';

interface DogCardProps {
  dog: Dog;
  onClick?: () => void;
  compact?: boolean;
}

const UPLOADS_URL = process.env.NEXT_PUBLIC_UPLOADS_URL || 'http://localhost:3001/uploads';

export default function DogCard({ dog, onClick, compact = false }: DogCardProps) {
  const photoUrl = dog.photo
    ? (dog.photo.startsWith('http') ? dog.photo : `${UPLOADS_URL.replace('/uploads', '')}${dog.photo}`)
    : null;

  if (compact) {
    return (
      <div className="flex items-center gap-1.5">
        <div className="w-7 h-7 rounded-full bg-gray-200 overflow-hidden flex-shrink-0">
          {photoUrl ? (
            <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-green-100">
              <PawPrint className="w-3.5 h-3.5 text-green-600" />
            </div>
          )}
        </div>
        <div className="min-w-0">
          <p className="text-xs font-semibold text-gray-900 truncate">{dog.name}</p>
          <p className="text-xs text-gray-500 truncate">{dog.breed || '믹스'}</p>
        </div>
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
            <img src={photoUrl} alt={dog.name} className="w-full h-full object-cover" />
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
