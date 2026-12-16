'use client';

import React, { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

// Track open modal stack so pressing Escape only closes the topmost modal
const openModalStack: string[] = [];

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '4xl';
}

const sizeClasses = {
  sm:  'sm:max-w-sm',
  md:  'sm:max-w-md',
  lg:  'sm:max-w-lg',
  xl:  'sm:max-w-xl',
  '2xl': 'sm:max-w-2xl',
  '4xl': 'sm:max-w-5xl',
};

export default function Modal({ isOpen, onClose, title, children, footer, size = 'md' }: ModalProps) {
  const modalId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    openModalStack.push(modalId);
    document.body.style.overflow = 'hidden';

    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openModalStack[openModalStack.length - 1] === modalId) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleEsc);

    return () => {
      const idx = openModalStack.lastIndexOf(modalId);
      if (idx !== -1) openModalStack.splice(idx, 1);
      document.removeEventListener('keydown', handleEsc);
      if (openModalStack.length === 0) {
        document.body.style.overflow = '';
      }
    };
  }, [isOpen, onClose, modalId]);

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title || '대화상자'}
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-hidden"
    >
      <div
        className="fixed inset-0 bg-black/55 backdrop-blur-sm animate-backdrop-in"
        onClick={onClose}
      />
      <div
        className={cn(
          'relative z-10 bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl w-full flex flex-col max-h-[90dvh] sm:max-h-[90vh] animate-modal-in overflow-hidden',
          sizeClasses[size]
        )}
      >
        {title ? (
          <div className="flex items-center justify-between p-4 sm:p-6 border-b border-gray-100 flex-shrink-0">
            <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="닫기"
              className="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="absolute top-3 right-3 z-20 bg-white/95 hover:bg-gray-100 text-gray-500 hover:text-gray-700 p-1.5 rounded-xl shadow-sm border border-gray-200 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        )}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 sm:p-6">{children}</div>
        {footer && (
          <div className="p-4 sm:p-6 border-t border-gray-100 bg-gray-50 rounded-b-2xl flex-shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
