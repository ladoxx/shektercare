'use client';

import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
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
  return '';
}

function PhotoLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/90 cursor-zoom-out"
      onClick={onClose}
    >
      <img
        src={src}
        alt={alt}
        className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg shadow-2xl"
        onClick={e => e.stopPropagation()}
      />
    </div>,
    document.body
  );
}

export default function DogCard({ dog, onClick, compact = false, twoPerCage = false }: DogCardProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [imgBroken, setImgBroken] = useState(false);

  const photoUrl = dog.photo && !imgBroken
    ? (dog.photo.startsWith('http') ? dog.photo : `${getUploadsBase()}${dog.photo}`)
    : null;

  const handlePhotoClick = (e: React.MouseEvent) => {
    if (!photoUrl) return;
    e.stopPropagation();
    setLightboxOpen(true);
  };

  if (compact) {
    const avatarSize = twoPerCage ? 'w-8 h-8' : 'w-10 h-10';
    const iconSize = twoPerCage ? 'w-3.5 h-3.5' : 'w-4 h-4';
    return (
      <>
        <div className="flex flex-col items-center gap-1 text-center">
          <div
            className={cn('rounded-full bg-gray-200 overflow-hidden flex-shrink-0 ring-2 ring-white shadow-sm', avatarSize, photoUrl ? 'cursor-zoom-in' : '')}
            onClick={handlePhotoClick}
          >
            {photoUrl ? (
              <img src={photoUrl} alt={dog.name} loading="lazy" onError={() => setImgBroken(true)} className="w-full h-full object-cover object-center" />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-green-100">
                <PawPrint className={cn('text-green-600', iconSize)} />
              </div>
            )}
          </div>
          <p className={cn(
            'font-semibold text-gray-900 w-full break-words line-clamp-1 leading-tight text-center',
            twoPerCage ? 'text-[11px]' : 'text-xs'
          )}>
            {dog.name}
          </p>
        </div>
        {lightboxOpen && photoUrl && (
          <PhotoLightbox src={photoUrl} alt={dog.name} onClose={() => setLightboxOpen(false)} />
        )}
      </>
    );
  }

  return (
    <>
      <button
        onClick={onClick}
        className="w-full text-left p-2 hover:bg-green-50 rounded-lg transition-colors group"
      >
        <div className="flex items-center gap-2">
          <div
            className={cn('w-10 h-10 rounded-full bg-gray-200 overflow-hidden flex-shrink-0', photoUrl ? 'cursor-zoom-in' : '')}
            onClick={handlePhotoClick}
          >
            {photoUrl ? (
              <img src={photoUrl} alt={dog.name} loading="lazy" onError={() => setImgBroken(true)} className="w-full h-full object-cover object-center" />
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
      {lightboxOpen && photoUrl && (
        <PhotoLightbox src={photoUrl} alt={dog.name} onClose={() => setLightboxOpen(false)} />
      )}
    </>
  );
}
