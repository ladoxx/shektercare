export const AI_COLORS = {
  // Deep Obsidian Canvas (distinctive Command Center look)
  bgVoid: '#070914',
  bgDeep: '#0D1126',
  bgCard: 'rgba(18, 24, 48, 0.84)',
  bgCardSolid: '#121830',
  bgGlass: 'rgba(255, 255, 255, 0.06)',
  bgGlassStrong: 'rgba(255, 255, 255, 0.11)',

  // Borders
  borderSubtle: 'rgba(255, 255, 255, 0.09)',
  borderGlow: 'rgba(34, 211, 238, 0.35)',
  borderAmber: 'rgba(245, 158, 11, 0.55)',
  borderEmerald: 'rgba(16, 185, 129, 0.48)',

  // Bioluminescent Accents
  cyan: '#22D3EE',
  cyanSoft: 'rgba(34, 211, 238, 0.16)',
  indigo: '#6366F1',
  indigoDeep: '#2D3082',
  indigoSoft: 'rgba(99, 102, 241, 0.18)',
  violet: '#A78BFA',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  emerald: '#10B981',
  emeraldSoft: 'rgba(16, 185, 129, 0.16)',
  rose: '#F43F5E',
  roseSoft: 'rgba(244, 63, 94, 0.16)',

  // Typography
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#8B98B8',
};

export const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '시스템 관리자',
  SHELTER_ADMIN: '보호소 총괄',
  SHELTER_MANAGER: '보호소 매니저',
  ADOPTION_TEAM: '입양팀',
  STAFF: '보호소 직원',
  READ_ONLY: '조회 전용',
};

export const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  IN_SHELTER: { label: '보호 중', color: '#34D399', bg: 'rgba(16, 185, 129, 0.18)' },
  HOSPITAL: { label: '병원 입원', color: '#FBBF24', bg: 'rgba(245, 158, 11, 0.2)' },
  TREATMENT: { label: '치료 중', color: '#FB923C', bg: 'rgba(251, 146, 60, 0.2)' },
  FOSTER: { label: '임시보호', color: '#38BDF8', bg: 'rgba(56, 189, 248, 0.2)' },
  ADOPTED: { label: '입양 완료', color: '#A78BFA', bg: 'rgba(167, 139, 250, 0.2)' },
  QUARANTINE: { label: '격리', color: '#F43F5E', bg: 'rgba(244, 63, 94, 0.2)' },
  RETURNED: { label: '반환', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.2)' },
  DECEASED: { label: '사망', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.18)' },
};
