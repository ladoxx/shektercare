import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { DogStatus, CageStatus, UserRole } from '@/types';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDate(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const d = new Date(date);
  return d.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
}

export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const d = new Date(date);
  return d.toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDogStatusText(status: DogStatus | string): string {
  const map: Record<string, string> = {
    IN_SHELTER: '보호 중',
    HOSPITAL: '병원',
    TREATMENT: '치료 중',
    RETURNED: '복귀',
    ADOPTED: '입양',
    QUARANTINE: '격리',
    FOSTER: '임시보호',
    DECEASED: '사망',
  };
  return map[status] || status;
}

export function getDogStatusColor(status: DogStatus | string): string {
  const map: Record<string, string> = {
    IN_SHELTER: 'bg-green-100 text-green-800',
    HOSPITAL: 'bg-orange-100 text-orange-800',
    TREATMENT: 'bg-yellow-100 text-yellow-800',
    RETURNED: 'bg-blue-100 text-blue-800',
    ADOPTED: 'bg-purple-100 text-purple-800',
    QUARANTINE: 'bg-red-100 text-red-800',
    FOSTER: 'bg-sky-100 text-sky-800',
    DECEASED: 'bg-gray-200 text-gray-600',
  };
  return map[status] || 'bg-gray-100 text-gray-800';
}

export function getCageStatusText(status: CageStatus | string): string {
  const map: Record<string, string> = {
    EMPTY: '비어있음',
    OCCUPIED: '사용 중',
    HOSPITAL: '병원',
    CLEANING: '청소 중',
    MAINTENANCE: '수리 중',
  };
  return map[status] || status;
}

export function getCageStatusColor(status: CageStatus | string): string {
  const map: Record<string, string> = {
    EMPTY: 'border-gray-300 bg-gray-50',
    OCCUPIED: 'border-green-400 bg-green-50',
    HOSPITAL: 'border-orange-400 bg-orange-50',
    CLEANING: 'border-blue-400 bg-blue-50',
    MAINTENANCE: 'border-red-400 bg-red-50',
  };
  return map[status] || 'border-gray-300 bg-gray-50';
}

export function getRoleText(role: UserRole | string): string {
  const map: Record<string, string> = {
    SUPER_ADMIN: '시스템 관리자',
    SHELTER_ADMIN: '보호소 관리자',
    SHELTER_MANAGER: '보호소 매니저',
    ADOPTION_TEAM: '입양팀',
    READ_ONLY: '읽기 전용',
    STAFF: '케어 직원',
  };
  return map[role] || role;
}

export function getRoleColor(role: UserRole | string): string {
  const map: Record<string, string> = {
    SUPER_ADMIN: 'bg-purple-100 text-purple-800',
    SHELTER_ADMIN: 'bg-blue-100 text-blue-800',
    SHELTER_MANAGER: 'bg-green-100 text-green-800',
    READ_ONLY: 'bg-gray-100 text-gray-800',
    STAFF: 'bg-teal-100 text-teal-800',
  };
  return map[role] || 'bg-gray-100 text-gray-800';
}

export function getGenderText(gender: string): string {
  return gender === 'MALE' ? '수컷' : '암컷';
}
