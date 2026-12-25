'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { permissionsApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { UserRole, PermissionKey, PERMISSION_KEYS, PermissionMap, PermissionTemplate, PermissionLog, User } from '@/types';
import { getRoleText, getRoleColor, formatDate, formatDateTime } from '@/lib/utils';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Users, Shield, BookTemplate, History, ChevronDown, ChevronRight, RotateCcw, Save, Plus, Trash2, Search, Check, X, Edit3, UserCheck, PawPrint, Building2, Stethoscope, Heart, Globe, FileBarChart2, Lock, HeartHandshake } from 'lucide-react';
import { cn } from '@/lib/utils';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';

// ── Permission categories ─────────────────────────────────────────
const PERMISSION_CATEGORIES = [
  {
    key: 'dog', label: '강아지 관리', icon: PawPrint, iconTone: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    permissions: [
      { key: 'dog_view', label: '조회' },
      { key: 'dog_create', label: '등록' },
      { key: 'dog_edit', label: '수정' },
      { key: 'dog_delete', label: '삭제' },
      { key: 'dog_photo', label: '사진 업로드' },
    ],
  },
  {
    key: 'cage', label: '보호소 관리', icon: Building2, iconTone: 'bg-blue-50 text-blue-600 border-blue-100',
    permissions: [
      { key: 'cage_view', label: '보호소 조회' },
      { key: 'cage_status_change', label: '보호소 상태 관리' },
      { key: 'cage_transfer', label: '보호소 이동' },
      { key: 'shelter_medication_manage', label: '정기 투약 일정 관리' },
    ],
  },
  {
    key: 'hospital', label: '병원 관리', icon: Stethoscope, iconTone: 'bg-orange-50 text-orange-600 border-orange-100',
    permissions: [
      { key: 'hospital_view', label: '조회' },
      { key: 'hospital_admit', label: '입원 처리' },
      { key: 'hospital_discharge', label: '퇴원 처리' },
      { key: 'hospital_notes', label: '진료 · 메모 작성' },
    ],
  },
  {
    key: 'adoption', label: '입양 관리', icon: Heart, iconTone: 'bg-rose-50 text-rose-600 border-rose-100',
    permissions: [
      { key: 'adoption_view', label: '조회' },
      { key: 'adoption_start', label: '입양 신청' },
      { key: 'adoption_approve', label: '입양 승인' },
      { key: 'foster_eligible_toggle', label: '임시보호 가능 표시' },
    ],
  },
  {
    key: 'adopt_portal', label: '입양 포털 관리', icon: Globe, iconTone: 'bg-indigo-50 text-indigo-600 border-indigo-100',
    permissions: [
      { key: 'adopt_portal_view', label: '포털 접근 · 조회' },
      { key: 'adopt_portal_manage', label: '프로필 · 신청 심사 관리' },
    ],
  },
  {
    key: 'sponsor_portal', label: '대모·대부 관리', icon: HeartHandshake, iconTone: 'bg-amber-50 text-amber-700 border-amber-100',
    permissions: [
      { key: 'sponsor_portal_view', label: '대모·대부 조회' },
      { key: 'sponsor_portal_manage', label: '게시글 등록 · 수정 · 삭제' },
    ],
  },
  {
    key: 'report', label: '보고서', icon: FileBarChart2, iconTone: 'bg-purple-50 text-purple-600 border-purple-100',
    permissions: [
      { key: 'report_excel', label: 'Excel 다운로드' },
      { key: 'report_system', label: '시스템 보고서' },
    ],
  },
  {
    key: 'user', label: '사용자 관리', icon: Users, iconTone: 'bg-slate-100 text-slate-700 border-slate-200',
    permissions: [
      { key: 'user_view', label: '조회' },
      { key: 'user_create', label: '사용자 생성' },
      { key: 'user_delete', label: '사용자 삭제' },
    ],
  },
] as const;

const TABS = ['users', 'roles', 'templates', 'logs'] as const;
type Tab = typeof TABS[number];

const ROLE_ORDER = ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER', 'ADOPTION_TEAM', 'READ_ONLY', 'STAFF'] as const;

// ── Main Page ─────────────────────────────────────────────────────
export default function PermissionsPage() {
  const { user: currentUser } = useAuth();
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<Tab>('users');

  useEffect(() => {
    if (currentUser && currentUser.role !== UserRole.SUPER_ADMIN) {
      router.push('/shelter/dashboard');
    }
  }, [currentUser]);

  if (!currentUser || currentUser.role !== UserRole.SUPER_ADMIN) return null;

  return (
    <div className="space-y-6">
      {/* Premium CARE Indigo Header Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#23266d] via-[#2d3082] to-[#3f44a6] p-5 sm:p-6 text-white shadow-sm">
        <div aria-hidden="true" className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-white/10 blur-2xl" />
        <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-white/15 ring-1 ring-white/25 backdrop-blur-sm flex items-center justify-center flex-shrink-0">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight">권한 관리</h1>
              <p className="text-indigo-100/85 text-xs sm:text-sm mt-1">
                입양 포털 · 대모·대부 관리 · 정기 투약 일정 · 사용자 관리를 포함해 역할별·개인별 접근 권한을 세밀하게 설정합니다
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1.5 rounded-xl bg-white/15 border border-white/15 text-xs font-semibold whitespace-nowrap">
              {PERMISSION_CATEGORIES.length}개 영역 · {PERMISSION_KEYS.length}개 세부 권한
            </span>
          </div>
        </div>
      </div>

      {/* Modern Segmented Tabs (2x2 Mobile, inline-flex Desktop — ZERO overflow) */}
      <div className="grid grid-cols-2 sm:inline-flex gap-1.5 bg-white border border-gray-200/80 shadow-sm rounded-2xl p-1.5">
        {[
          { key: 'users', label: '사용자 권한', icon: Users },
          { key: 'roles', label: '역할 기본 권한', icon: Shield },
          { key: 'templates', label: '권한 템플릿', icon: BookTemplate },
          { key: 'logs', label: '변경 이력', icon: History },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key as Tab)}
            className={cn(
              'px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-semibold rounded-xl transition-all flex items-center justify-center gap-1.5 whitespace-nowrap',
              activeTab === tab.key
                ? 'bg-[#2d3082] text-white shadow-sm'
                : 'text-gray-600 hover:text-gray-900 hover:bg-gray-50'
            )}
          >
            <tab.icon className="w-4 h-4 flex-shrink-0" />
            <span className="truncate">{tab.label}</span>
          </button>
        ))}
      </div>

      {activeTab === 'users' && <UsersPermissionTab />}
      {activeTab === 'roles' && <RoleDefaultsTab />}
      {activeTab === 'templates' && <TemplatesTab />}
      {activeTab === 'logs' && <LogsTab />}
    </div>
  );
}

// ── Tab 1: Users + Permission Detail ──────────────────────────────
function UsersPermissionTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  useEffect(() => {
    permissionsApi.getUsers()
      .then(setUsers)
      .catch(() => toast.error('사용자 목록 로드 실패'))
      .finally(() => setIsLoading(false));
  }, []);

  const filtered = users.filter(u => {
    const matchSearch = !search || u.name.toLowerCase().includes(search.toLowerCase()) || u.email.toLowerCase().includes(search.toLowerCase());
    const matchRole = !roleFilter || u.role === roleFilter;
    return matchSearch && matchRole;
  });

  const selectedUser = users.find(u => u.id === selectedUserId);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* User List */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="px-4 py-3 border-b border-gray-100">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="이름, 이메일 검색..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-korean-400"
              />
            </div>
            <select
              value={roleFilter}
              onChange={e => setRoleFilter(e.target.value)}
              className="text-sm border border-gray-200 rounded-lg px-2 py-2 focus:outline-none focus:ring-2 focus:ring-korean-400"
            >
              <option value="">전체 역할</option>
              {Object.values(UserRole).map(r => (
                <option key={r} value={r}>{getRoleText(r)}</option>
              ))}
            </select>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12"><LoadingSpinner /></div>
        ) : (
          <div className="divide-y divide-gray-50 max-h-[500px] overflow-y-auto">
            {filtered.map(u => (
              <button
                key={u.id}
                onClick={() => setSelectedUserId(u.id)}
                className={cn(
                  'w-full flex items-center gap-3 px-4 py-3 hover:bg-gray-50 transition-colors text-left',
                  selectedUserId === u.id && 'bg-korean-50 border-l-2 border-korean-500'
                )}
              >
                <div className="w-8 h-8 rounded-full bg-korean-100 text-korean-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                  {u.name[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-900 truncate">{u.name}</p>
                  <p className="text-xs text-gray-400 truncate">{u.email}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', getRoleColor(u.role))}>
                    {getRoleText(u.role)}
                  </span>
                  <ChevronRight className="w-4 h-4 text-gray-300" />
                </div>
              </button>
            ))}
            {filtered.length === 0 && (
              <div className="text-center py-10 text-gray-400 text-sm">
                <Users className="w-8 h-8 mx-auto mb-2 opacity-30" />
                사용자가 없습니다
              </div>
            )}
          </div>
        )}
      </div>

      {/* Permission Detail */}
      {selectedUser ? (
        <PermissionDetail
          userId={selectedUser.id}
          userName={selectedUser.name}
          userRole={selectedUser.role}
          onUpdated={() => {}}
        />
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center py-20">
          <div className="text-center text-gray-400">
            <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">좌측에서 사용자를 선택하세요</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Permission Detail ──────────────────────────────────────────────
function PermissionDetail({ userId, userName, userRole, onUpdated }: {
  userId: string; userName: string; userRole: string; onUpdated: () => void;
}) {
  const [data, setData] = useState<{ permissions: PermissionMap; overrides: Record<string, boolean>; roleDefaults: Record<string, boolean> } | null>(null);
  const [localPerms, setLocalPerms] = useState<PermissionMap | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({ dog: true, adopt_portal: true, sponsor_portal: true });
  const [templates, setTemplates] = useState<PermissionTemplate[]>([]);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const [permData, tmpl] = await Promise.all([
        permissionsApi.getUser(userId),
        permissionsApi.getTemplates(),
      ]);
      setData(permData);
      setLocalPerms({ ...permData.permissions });
      setTemplates(tmpl);
    } catch { toast.error('권한 로드 실패'); }
    finally { setIsLoading(false); }
  }, [userId]);

  useEffect(() => { load(); }, [load]);

  const handleToggle = (key: PermissionKey) => {
    setLocalPerms(p => p ? { ...p, [key]: !p[key] } : p);
  };

  const handleToggleCategory = (keys: readonly { readonly key: string }[], enableAll: boolean) => {
    setLocalPerms(p => {
      if (!p) return p;
      const next = { ...p };
      for (const item of keys) {
        next[item.key as PermissionKey] = enableAll;
      }
      return next;
    });
  };

  const hasChanges = localPerms && data
    ? PERMISSION_KEYS.some(k => localPerms[k] !== data.permissions[k])
    : false;

  const handleSave = async () => {
    if (!localPerms) return;
    setIsSaving(true);
    try {
      await permissionsApi.update(userId, localPerms as Record<string, boolean>);
      toast.success('권한이 저장되었습니다.');
      await load();
      onUpdated();
    } catch { toast.error('저장 실패'); }
    finally { setIsSaving(false); }
  };

  const handleReset = async () => {
    setIsResetting(true);
    try {
      await permissionsApi.reset(userId);
      toast.success('역할 기본값으로 초기화되었습니다.');
      await load();
    } catch { toast.error('초기화 실패'); }
    finally { setIsResetting(false); }
  };

  const handleApplyTemplate = async (templateId: string) => {
    try {
      await permissionsApi.applyTemplate(userId, templateId);
      toast.success('템플릿이 적용되었습니다.');
      setShowTemplateModal(false);
      await load();
    } catch { toast.error('템플릿 적용 실패'); }
  };

  if (isLoading) return <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex items-center justify-center py-20"><LoadingSpinner /></div>;
  if (!localPerms || !data) return null;

  const totalEnabled = PERMISSION_KEYS.filter(k => localPerms[k]).length;
  const overrideCount = Object.keys(data.overrides || {}).length;
  const isSuperTarget = userRole === UserRole.SUPER_ADMIN;

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 bg-gradient-to-r from-slate-50/80 to-white">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#2d3082] text-white flex items-center justify-center text-sm font-bold shadow-sm flex-shrink-0">
              {userName[0]}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="font-bold text-gray-900 truncate">{userName}</p>
                <span className={cn('text-[11px] px-2.5 py-0.5 rounded-full font-semibold whitespace-nowrap', getRoleColor(userRole))}>
                  {getRoleText(userRole)}
                </span>
              </div>
              <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500">
                <span className="font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                  활성 {totalEnabled}/{PERMISSION_KEYS.length}
                </span>
                {overrideCount > 0 && (
                  <span className="font-medium text-korean-700 bg-korean-50 px-2 py-0.5 rounded-full">
                    개별 설정 {overrideCount}개
                  </span>
                )}
              </div>
            </div>
          </div>
          {!isSuperTarget && (
            <button
              onClick={() => setShowTemplateModal(true)}
              className="px-3 py-1.5 rounded-xl border border-korean-200 bg-korean-50 hover:bg-korean-100 text-xs text-korean-700 font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <BookTemplate className="w-3.5 h-3.5" />
              템플릿 적용
            </button>
          )}
        </div>
        {isSuperTarget && (
          <div className="mt-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 flex-shrink-0" />
            <span>최고 관리자(SUPER_ADMIN)는 항상 모든 권한을 보유하며 제한할 수 없습니다.</span>
          </div>
        )}
      </div>

      {/* Permission Categories */}
      <div className="flex-1 overflow-y-auto max-h-[460px] divide-y divide-gray-100">
        {PERMISSION_CATEGORIES.map(cat => {
          const CatIcon = cat.icon;
          const catEnabledCount = cat.permissions.filter(p => localPerms[p.key as PermissionKey]).length;
          const allOn = catEnabledCount === cat.permissions.length;
          return (
            <div key={cat.key}>
              <div className="flex items-center gap-2.5 px-4 sm:px-5 py-3 hover:bg-gray-50/70 transition-colors">
                <button
                  type="button"
                  onClick={() => setExpanded(p => ({ ...p, [cat.key]: !p[cat.key] }))}
                  className="flex items-center gap-2.5 flex-1 text-left min-w-0"
                >
                  <span className={cn('w-7 h-7 rounded-lg border flex items-center justify-center flex-shrink-0', cat.iconTone)}>
                    <CatIcon className="w-3.5 h-3.5" />
                  </span>
                  <span className="text-sm font-semibold text-gray-800 truncate">{cat.label}</span>
                  <span className={cn(
                    'text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap',
                    catEnabledCount === cat.permissions.length
                      ? 'bg-emerald-50 text-emerald-700'
                      : catEnabledCount > 0
                      ? 'bg-korean-50 text-korean-700'
                      : 'bg-gray-100 text-gray-500'
                  )}>
                    {catEnabledCount}/{cat.permissions.length}
                  </span>
                  <span className="ml-auto text-gray-400">
                    {expanded[cat.key] ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </span>
                </button>
                {!isSuperTarget && (
                  <button
                    type="button"
                    onClick={() => handleToggleCategory(cat.permissions, !allOn)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border border-gray-200 bg-white hover:bg-gray-50 text-gray-600 whitespace-nowrap transition-colors"
                  >
                    {allOn ? '전체 끄기' : '전체 켜기'}
                  </button>
                )}
              </div>
              {expanded[cat.key] && (
                <div className="px-4 sm:px-5 pb-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {cat.permissions.map(perm => {
                    const k = perm.key as PermissionKey;
                    const isOn = isSuperTarget ? true : localPerms[k];
                    const isOverridden = !isSuperTarget && k in data.overrides;
                    return (
                      <button
                        key={k}
                        type="button"
                        role="switch"
                        aria-checked={Boolean(isOn)}
                        disabled={isSuperTarget}
                        onClick={() => !isSuperTarget && handleToggle(k)}
                        className={cn(
                          'flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-left border transition-all text-sm min-h-[44px]',
                          isOn
                            ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                            : 'bg-gray-50/70 border-gray-200/70 text-gray-500 hover:bg-gray-100/80',
                          isOverridden && 'ring-2 ring-korean-400/50 border-korean-300',
                          isSuperTarget && 'opacity-70 cursor-not-allowed'
                        )}
                      >
                        <span
                          className={cn(
                            'w-9 h-5 rounded-full transition-all flex-shrink-0 relative',
                            isOn ? 'bg-emerald-500' : 'bg-gray-300'
                          )}
                        >
                          <span className={cn(
                            'absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-all',
                            isOn ? 'right-0.5' : 'left-0.5'
                          )} />
                        </span>
                        <span className="flex-1 font-medium leading-snug">{perm.label}</span>
                        {isOverridden && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-korean-100 text-korean-700 whitespace-nowrap" title="역할 기본값과 다름">
                            개별
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className={cn(
        'px-5 py-3.5 border-t flex items-center justify-between gap-2 flex-wrap transition-colors',
        hasChanges ? 'bg-korean-50/80 border-korean-200' : 'bg-gray-50 border-gray-100'
      )}>
        <button
          onClick={handleReset}
          disabled={isResetting || isSuperTarget}
          className="text-xs text-gray-500 hover:text-gray-800 flex items-center gap-1 disabled:opacity-40 whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          역할 기본값으로 초기화
        </button>
        <div className="flex items-center gap-2.5">
          {hasChanges && (
            <>
              <span className="text-xs font-semibold text-korean-700 hidden sm:inline">변경사항 있음</span>
              <button onClick={() => setLocalPerms({ ...data.permissions })} className="text-xs text-gray-500 hover:text-gray-800 font-medium">취소</button>
            </>
          )}
          <Button size="sm" loading={isSaving} onClick={handleSave} disabled={!hasChanges || isSuperTarget}>
            <Save className="w-3.5 h-3.5" />
            저장
          </Button>
        </div>
      </div>

      {/* Template Apply Modal */}
      <Modal
        isOpen={showTemplateModal}
        onClose={() => setShowTemplateModal(false)}
        title="권한 템플릿 적용"
        size="sm"
        footer={<Button variant="ghost" onClick={() => setShowTemplateModal(false)}>닫기</Button>}
      >
        {templates.length === 0 ? (
          <p className="text-sm text-gray-500 text-center py-4">저장된 템플릿이 없습니다</p>
        ) : (
          <div className="space-y-2">
            {templates.map(t => (
              <div key={t.id} className="flex items-center justify-between p-3 border border-gray-200 rounded-lg hover:bg-gray-50">
                <div>
                  <p className="text-sm font-medium text-gray-900">{t.name}</p>
                  {t.description && <p className="text-xs text-gray-400">{t.description}</p>}
                </div>
                <Button size="sm" onClick={() => handleApplyTemplate(t.id)}>적용</Button>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}

// ── Tab: Role Defaults ─────────────────────────────────────────────
function RoleDefaultsTab() {
  const [roleDefaults, setRoleDefaults] = useState<Record<string, Record<string, boolean>>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    permissionsApi.getRoleDefaults()
      .then(data => { setRoleDefaults(data); })
      .catch(() => toast.error('역할 권한 로드 실패'))
      .finally(() => setIsLoading(false));
  }, []);

  const toggle = (role: string, key: string) => {
    setRoleDefaults(prev => ({
      ...prev,
      [role]: { ...prev[role], [key]: !prev[role]?.[key] },
    }));
    setHasChanges(true);
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await permissionsApi.updateRoleDefaults(roleDefaults);
      toast.success('역할 기본 권한이 저장되었습니다.');
      setHasChanges(false);
    } catch { toast.error('저장 실패'); }
    finally { setIsSaving(false); }
  };

  if (isLoading) return <div className="flex justify-center py-16"><LoadingSpinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">역할별 기본 권한을 설정합니다. 개별 사용자 오버라이드가 있으면 개인 설정이 우선 적용됩니다.</p>
        </div>
        <Button loading={isSaving} onClick={handleSave} disabled={!hasChanges}>
          <Save className="w-4 h-4" />
          저장
        </Button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 w-40 sticky left-0 bg-gray-50">권한</th>
                {ROLE_ORDER.map(role => (
                  <th key={role} className="px-3 py-3 text-center">
                    <span className={cn('text-xs font-medium px-2 py-0.5 rounded-full', getRoleColor(role))}>
                      {getRoleText(role)}
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {PERMISSION_CATEGORIES.map(cat => (
                <React.Fragment key={cat.key}>
                  <tr className="bg-slate-50/80 border-y border-gray-100">
                    <td colSpan={ROLE_ORDER.length + 1} className="px-4 py-2 text-xs font-bold text-gray-700">
                      <span className="inline-flex items-center gap-2">
                        <cat.icon className="w-3.5 h-3.5 text-korean-600" />
                        {cat.label}
                      </span>
                    </td>
                  </tr>
                  {cat.permissions.map(perm => (
                    <tr key={perm.key} className="border-b border-gray-50 hover:bg-gray-50/30">
                      <td className="px-4 py-2.5 text-gray-700 text-xs sticky left-0 bg-white">{perm.label}</td>
                      {ROLE_ORDER.map(role => {
                        const isOn = roleDefaults[role]?.[perm.key] ?? false;
                        const isSuper = role === 'SUPER_ADMIN';
                        return (
                          <td key={role} className="px-3 py-2.5 text-center">
                            <button
                              onClick={() => !isSuper && toggle(role, perm.key)}
                              disabled={isSuper}
                              className={cn(
                                'w-8 h-4 rounded-full transition-all mx-auto relative block',
                                isOn ? 'bg-green-500' : 'bg-gray-200',
                                isSuper && 'opacity-50 cursor-not-allowed'
                              )}
                            >
                              <span className={cn('absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-all', isOn ? 'right-0.5' : 'left-0.5')} />
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-gray-400">* SUPER_ADMIN은 항상 모든 권한을 가집니다.</p>
    </div>
  );
}

// ── Tab 2: Templates ───────────────────────────────────────────────
function TemplatesTab() {
  const [templates, setTemplates] = useState<PermissionTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkTemplate, setBulkTemplate] = useState<PermissionTemplate | null>(null);
  const [bulkMode, setBulkMode] = useState<'role' | 'users'>('role');
  const [bulkRole, setBulkRole] = useState('');
  const [bulkUsers, setBulkUsers] = useState<string[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isApplying, setIsApplying] = useState(false);
  const [editing, setEditing] = useState<PermissionTemplate | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formPerms, setFormPerms] = useState<Record<string, boolean>>(
    Object.fromEntries(PERMISSION_KEYS.map(k => [k, false]))
  );
  const [isSaving, setIsSaving] = useState(false);

  const load = () => {
    permissionsApi.getTemplates()
      .then(setTemplates)
      .catch(() => toast.error('로드 실패'))
      .finally(() => setIsLoading(false));
  };
  useEffect(() => {
    load();
    permissionsApi.getUsers().then(setAllUsers).catch(() => {});
  }, []);

  const openBulkApply = (t: PermissionTemplate) => {
    setBulkTemplate(t);
    setBulkMode('role');
    setBulkRole('');
    setBulkUsers([]);
    setShowBulkModal(true);
  };

  const handleBulkApply = async () => {
    if (!bulkTemplate) return;
    if (bulkMode === 'role' && !bulkRole) { toast.error('역할을 선택하세요'); return; }
    if (bulkMode === 'users' && bulkUsers.length === 0) { toast.error('사용자를 선택하세요'); return; }
    setIsApplying(true);
    try {
      const payload = bulkMode === 'role'
        ? { role: bulkRole }
        : { userIds: bulkUsers };
      const result = await permissionsApi.applyTemplateBulk(bulkTemplate.id, payload);
      toast.success(`${result.appliedCount}명에게 적용되었습니다.`);
      setShowBulkModal(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '적용 실패');
    } finally { setIsApplying(false); }
  };

  const openCreate = () => {
    setEditing(null);
    setFormName(''); setFormDesc('');
    setFormPerms(Object.fromEntries(PERMISSION_KEYS.map(k => [k, false])));
    setShowModal(true);
  };

  const openEdit = (t: PermissionTemplate) => {
    setEditing(t);
    setFormName(t.name); setFormDesc(t.description || '');
    setFormPerms({ ...Object.fromEntries(PERMISSION_KEYS.map(k => [k, false])), ...t.permissions });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formName.trim()) { toast.error('템플릿 이름을 입력하세요'); return; }
    setIsSaving(true);
    try {
      if (editing) {
        await permissionsApi.updateTemplate(editing.id, { name: formName, description: formDesc, permissions: formPerms });
        toast.success('수정되었습니다.');
      } else {
        await permissionsApi.createTemplate({ name: formName, description: formDesc, permissions: formPerms });
        toast.success('템플릿이 생성되었습니다.');
      }
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장 실패');
    } finally { setIsSaving(false); }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('삭제하시겠습니까?')) return;
    try {
      await permissionsApi.deleteTemplate(id);
      toast.success('삭제되었습니다.');
      load();
    } catch { toast.error('삭제 실패'); }
  };

  if (isLoading) return <div className="flex justify-center py-12"><LoadingSpinner /></div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <p className="text-sm text-gray-500">권한 프리셋을 만들어 사용자에게 빠르게 적용합니다</p>
        <Button onClick={openCreate}><Plus className="w-4 h-4" />새 템플릿</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {templates.map(t => (
          <div key={t.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 flex flex-col gap-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">{t.name}</h3>
                {t.description && <p className="text-xs text-gray-400 mt-0.5">{t.description}</p>}
              </div>
              <div className="flex gap-1">
                <button onClick={() => openEdit(t)} className="p-1.5 text-gray-400 hover:text-korean-600 hover:bg-korean-50 rounded-lg" title="수정">
                  <Edit3 className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => handleDelete(t.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg" title="삭제">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1">
              {PERMISSION_CATEGORIES.map(cat => {
                const onCount = cat.permissions.filter(p => (t.permissions as any)[p.key]).length;
                if (onCount === 0) return null;
                const CatIcon = cat.icon;
                return (
                  <span key={cat.key} className="inline-flex items-center gap-1 text-xs bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CatIcon className="w-3 h-3 flex-shrink-0" />
                    {cat.label} {`${onCount}/${cat.permissions.length}`}
                  </span>
                );
              })}
            </div>
            <Button size="sm" onClick={() => openBulkApply(t)} className="mt-auto">
              <UserCheck className="w-3.5 h-3.5" />
              일괄 적용
            </Button>
          </div>
        ))}
        {templates.length === 0 && (
          <div className="col-span-3 text-center py-12 text-gray-400">
            <Shield className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">템플릿이 없습니다. 새 템플릿을 만들어보세요.</p>
          </div>
        )}
      </div>

      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? '템플릿 수정' : '새 권한 템플릿'}
        size="lg"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowModal(false)}>취소</Button>
            <Button loading={isSaving} onClick={handleSave}>저장</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="템플릿 이름 *" value={formName} onChange={e => setFormName(e.target.value)} />
          <Input label="설명" value={formDesc} onChange={e => setFormDesc(e.target.value)} />
          <div>
            <p className="text-sm font-medium text-gray-700 mb-2">권한 설정</p>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {PERMISSION_CATEGORIES.map(cat => (
                <div key={cat.key} className="border border-gray-100 rounded-lg p-3">
                  <p className="text-xs font-bold text-gray-700 mb-2 flex items-center gap-1.5">
                    <cat.icon className="w-3.5 h-3.5 text-korean-600" />
                    {cat.label}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {cat.permissions.map(perm => (
                      <label key={perm.key} className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={!!formPerms[perm.key]}
                          onChange={e => setFormPerms(p => ({ ...p, [perm.key]: e.target.checked }))}
                          className="rounded text-korean-600"
                        />
                        <span className="text-sm text-gray-700">{perm.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      {/* Bulk Apply Modal */}
      <Modal
        isOpen={showBulkModal}
        onClose={() => setShowBulkModal(false)}
        title={`일괄 적용: ${bulkTemplate?.name}`}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowBulkModal(false)}>취소</Button>
            <Button loading={isApplying} onClick={handleBulkApply}>적용</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <button
              onClick={() => setBulkMode('role')}
              className={cn('flex-1 py-2 text-sm font-medium rounded-lg border transition-colors', bulkMode === 'role' ? 'bg-korean-600 text-white border-korean-600' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}
            >역할 전체에 적용</button>
            <button
              onClick={() => setBulkMode('users')}
              className={cn('flex-1 py-2 text-sm font-medium rounded-lg border transition-colors', bulkMode === 'users' ? 'bg-korean-600 text-white border-korean-600' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}
            >사용자 선택</button>
          </div>

          {bulkMode === 'role' ? (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">선택한 역할의 모든 사용자에게 이 템플릿이 적용됩니다.</p>
              <select
                value={bulkRole}
                onChange={e => setBulkRole(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-400"
              >
                <option value="">역할 선택...</option>
                {ROLE_ORDER.filter(r => r !== 'SUPER_ADMIN').map(r => (
                  <option key={r} value={r}>{getRoleText(r)} ({allUsers.filter(u => u.role === r).length}명)</option>
                ))}
              </select>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-gray-500">개별 사용자를 선택합니다.</p>
              <div className="max-h-56 overflow-y-auto border border-gray-200 rounded-lg divide-y divide-gray-50">
                {ROLE_ORDER.filter(r => r !== 'SUPER_ADMIN').map(role => {
                  const roleUsers = allUsers.filter(u => u.role === role);
                  if (roleUsers.length === 0) return null;
                  return (
                    <div key={role}>
                      <div className="flex items-center justify-between px-3 py-1.5 bg-gray-50">
                        <span className="text-xs font-medium text-gray-500">{getRoleText(role)}</span>
                        <button
                          className="text-xs text-korean-600 hover:underline"
                          onClick={() => {
                            const ids = roleUsers.map(u => u.id);
                            const allSelected = ids.every(id => bulkUsers.includes(id));
                            setBulkUsers(prev => allSelected ? prev.filter(id => !ids.includes(id)) : [...new Set([...prev, ...ids])]);
                          }}
                        >전체 선택</button>
                      </div>
                      {roleUsers.map(u => (
                        <label key={u.id} className="flex items-center gap-3 px-3 py-2 hover:bg-gray-50 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={bulkUsers.includes(u.id)}
                            onChange={e => setBulkUsers(prev => e.target.checked ? [...prev, u.id] : prev.filter(id => id !== u.id))}
                            className="rounded text-korean-600"
                          />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium text-gray-900 truncate">{u.name}</p>
                            <p className="text-xs text-gray-400 truncate">{u.email}</p>
                          </div>
                        </label>
                      ))}
                    </div>
                  );
                })}
              </div>
              {bulkUsers.length > 0 && <p className="text-xs text-korean-600 font-medium">{bulkUsers.length}명 선택됨</p>}
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
}

// ── Tab 3: Logs ────────────────────────────────────────────────────
function LogsTab() {
  const [logs, setLogs] = useState<PermissionLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = async (overrides?: { from?: string; to?: string }) => {
    setIsLoading(true);
    try {
      const f = overrides?.from !== undefined ? overrides.from : fromDate;
      const t = overrides?.to !== undefined ? overrides.to : toDate;
      const params: any = {};
      if (f) params.from = f;
      if (t) params.to = t;
      const data = await permissionsApi.getLogs(params);
      setLogs(data);
    } catch { toast.error('로그 로드 실패'); }
    finally { setIsLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const PERM_LABEL: Record<string, string> = {};
  PERMISSION_CATEGORIES.forEach(cat => cat.permissions.forEach(p => { PERM_LABEL[p.key] = `${cat.label} › ${p.label}`; }));

  return (
    <div className="space-y-4">
      <div className="flex gap-3 items-end flex-wrap">
        <div>
          <label className="block text-xs text-gray-500 mb-1">시작일</label>
          <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-korean-400" />
        </div>
        <div>
          <label className="block text-xs text-gray-500 mb-1">종료일</label>
          <input type="date" value={toDate} onChange={e => setToDate(e.target.value)}
            className="text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-korean-400" />
        </div>
        <Button variant="outline" onClick={() => load()}>검색</Button>
        {(fromDate || toDate) && (
          <Button variant="ghost" onClick={() => { setFromDate(''); setToDate(''); load({ from: '', to: '' }); }}>초기화</Button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="flex justify-center py-12"><LoadingSpinner /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">날짜</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">변경자</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">대상 사용자</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">권한</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">변경</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">메모</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {logs.map(log => (
                  <tr key={log.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 text-xs text-gray-500 whitespace-nowrap">{formatDateTime(log.createdAt)}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{log.changedBy?.name || '-'}</td>
                    <td className="px-4 py-3">
                      <div className="text-sm text-gray-900">{log.targetUser?.name}</div>
                      <div className="text-xs text-gray-400">{getRoleText(log.targetUser?.role)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-600">{PERM_LABEL[log.permissionKey] || log.permissionKey}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1 text-xs">
                        <span className={log.oldValue ? 'text-green-600' : 'text-red-500'}>{log.oldValue ? '허용' : '거부'}</span>
                        <span className="text-gray-300">→</span>
                        <span className={log.newValue ? 'text-green-600 font-semibold' : 'text-red-500 font-semibold'}>{log.newValue ? '허용' : '거부'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-gray-400">{log.note || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {logs.length === 0 && (
              <div className="text-center py-12 text-gray-400">
                <History className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-sm">변경 이력이 없습니다</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
