export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  SHELTER_ADMIN = 'SHELTER_ADMIN',
  SHELTER_MANAGER = 'SHELTER_MANAGER',
  ADOPTION_TEAM = 'ADOPTION_TEAM',
  READ_ONLY = 'READ_ONLY',
  STAFF = 'STAFF',
}

export const ROLE_RANK: Record<string, number> = {
  SUPER_ADMIN: 1,
  SHELTER_ADMIN: 2,
  SHELTER_MANAGER: 3,
  ADOPTION_TEAM: 4,
  READ_ONLY: 5,
  STAFF: 5,
};

export function getRoleText(role: string): string {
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

export const getRoleLabel = getRoleText;

export function getRoleColor(role: string): string {
  const map: Record<string, string> = {
    SUPER_ADMIN: '#ef4444',
    SHELTER_ADMIN: '#3b82f6',
    SHELTER_MANAGER: '#14b8a6',
    ADOPTION_TEAM: '#a855f7',
    READ_ONLY: '#94a3b8',
    STAFF: '#f59e0b',
  };
  return map[role] || '#94a3b8';
}
