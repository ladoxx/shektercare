'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usersApi, sheltersApi, contentApi } from '@/lib/api';
import { User, UserRole, Shelter } from '@/types';
import { useAuth } from '@/lib/auth';
import { usePermissions } from '@/hooks/usePermission';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import {
  Users,
  Plus,
  Edit3,
  UserX,
  UserCheck,
  Trash2,
  Settings,
  Search,
  X,
  RefreshCw,
  Shield,
  Building2,
  Mail,
  Phone,
  Calendar,
  AlertCircle,
  RotateCcw,
} from 'lucide-react';
import { getRoleText, formatDate } from '@/lib/utils';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';

const ROLE_RANK: Record<string, number> = {
  SUPER_ADMIN: 1,
  SHELTER_ADMIN: 2,
  SHELTER_MANAGER: 3,
  ADOPTION_TEAM: 4,
  READ_ONLY: 5,
  STAFF: 5,
};

const ALL_ROLE_OPTIONS = [
  { value: 'SUPER_ADMIN', label: '시스템 관리자' },
  { value: 'SHELTER_ADMIN', label: '보호소 관리자' },
  { value: 'SHELTER_MANAGER', label: '보호소 매니저' },
  { value: 'ADOPTION_TEAM', label: '입양팀' },
  { value: 'READ_ONLY', label: '읽기 전용' },
  { value: 'STAFF', label: '케어 직원' },
];

const roleBadgeColor: Record<string, 'purple' | 'blue' | 'green' | 'yellow' | 'gray' | 'red'> = {
  SUPER_ADMIN: 'purple',
  SHELTER_ADMIN: 'blue',
  SHELTER_MANAGER: 'green',
  ADOPTION_TEAM: 'yellow',
  READ_ONLY: 'gray',
  STAFF: 'green',
};

const roleAvatarClass: Record<string, string> = {
  SUPER_ADMIN: 'bg-purple-100 text-purple-700',
  SHELTER_ADMIN: 'bg-blue-100 text-blue-700',
  SHELTER_MANAGER: 'bg-emerald-100 text-emerald-700',
  ADOPTION_TEAM: 'bg-amber-100 text-amber-700',
  READ_ONLY: 'bg-gray-100 text-gray-600',
  STAFF: 'bg-teal-100 text-teal-700',
};

const DEFAULT_ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '시스템 관리자',
  SHELTER_ADMIN: '보호소 관리자',
  SHELTER_MANAGER: '보호소 매니저',
  ADOPTION_TEAM: '입양팀',
  READ_ONLY: '읽기 전용',
  STAFF: '케어 직원',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const perms = usePermissions(['user_view', 'user_create', 'user_delete']);
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<'users' | 'settings'>('users');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    role: 'READ_ONLY',
    shelterId: '',
  });

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [shelterFilter, setShelterFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // System settings (SUPER_ADMIN only)
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>({ ...DEFAULT_ROLE_LABELS });
  const [isSavingSettings, setIsSavingSettings] = useState(false);

  const isSuperAdmin = currentUser?.role === UserRole.SUPER_ADMIN;
  const isAdminOrAbove = isSuperAdmin || currentUser?.role === UserRole.SHELTER_ADMIN;
  const isManager = currentUser?.role === UserRole.SHELTER_MANAGER;

  // SUPER_ADMIN can manage anyone except themselves
  // Others can only manage users with a strictly lower rank
  const canManageUser = (target: User) => {
    if (target.id === currentUser?.id) return false;
    if (currentUser?.role === UserRole.SUPER_ADMIN) return true;
    const myRank = ROLE_RANK[currentUser?.role || ''] ?? 99;
    const targetRank = ROLE_RANK[target.role] ?? 99;
    return targetRank > myRank;
  };

  useEffect(() => {
    if (!currentUser) return;
    if (!perms.user_view) {
      setIsLoading(false);
      return;
    }
    load();
    loadSettings();
    if (isAdminOrAbove) {
      sheltersApi
        .getAll()
        .then((d: any) => setShelters(Array.isArray(d) ? d : d?.shelters || []))
        .catch(console.error);
    }
  }, [currentUser?.id, perms.user_view]);

  const load = async (silent = false) => {
    if (silent) setIsRefreshing(true);
    else setIsLoading(true);
    setLoadError(null);
    try {
      const data = await usersApi.getAll();
      setUsers(Array.isArray(data) ? data : []);
    } catch {
      setLoadError('사용자 목록을 불러오지 못했습니다.');
      toast.error('데이터 로드 실패');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  const loadSettings = async () => {
    try {
      const data = isSuperAdmin ? await contentApi.getAllAuth() : await contentApi.getAll();
      const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
      if (raw) {
        const parsed = JSON.parse(raw.content || '{}');
        if (parsed.roleLabels) setRoleLabels({ ...DEFAULT_ROLE_LABELS, ...parsed.roleLabels });
      }
    } catch {}
  };

  const handleSaveSettings = async () => {
    setIsSavingSettings(true);
    try {
      const data = await contentApi.getAllAuth();
      const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
      if (raw) {
        const current = JSON.parse(raw.content || '{}');
        await contentApi.update(raw.id, {
          content: JSON.stringify({ ...current, roleLabels }),
        });
      } else {
        await contentApi.create({
          section: 'app_settings',
          title: 'App Settings',
          content: JSON.stringify({ roleLabels }),
          isVisible: false,
        });
        await loadSettings();
      }
      toast.success('역할 이름이 저장되었습니다.');
    } catch {
      toast.error('저장 실패');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setFormData({
      name: '',
      email: '',
      password: '',
      phone: '',
      role: isManager ? 'STAFF' : 'READ_ONLY',
      shelterId: '',
    });
    setShowModal(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setFormData({
      name: u.name,
      email: u.email,
      password: '',
      phone: u.phone || '',
      role: u.role,
      shelterId: u.shelterId || '',
    });
    setShowModal(true);
  };

  const openDelete = (u: User) => {
    setDeletingUser(u);
    setShowDeleteModal(true);
  };

  const handleSave = async () => {
    if (!formData.name.trim() || !formData.email.trim()) {
      toast.error('이름과 이메일은 필수입니다.');
      return;
    }
    if (!editing && !formData.password) {
      toast.error('비밀번호를 입력하세요.');
      return;
    }
    setIsSaving(true);
    try {
      const data: any = {
        ...formData,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
      };
      if (!data.password) delete data.password;
      if (!data.shelterId) data.shelterId = null;
      if (editing) {
        if (!isSuperAdmin) {
          delete data.role;
          delete data.shelterId;
        }
        await usersApi.update(editing.id, data);
        toast.success('수정되었습니다.');
      } else {
        await usersApi.create(data);
        toast.success('사용자가 추가되었습니다.');
      }
      setShowModal(false);
      load(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장 실패');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;
    setIsDeleting(true);
    try {
      await usersApi.delete(deletingUser.id);
      toast.success('사용자가 삭제되었습니다.');
      setShowDeleteModal(false);
      setDeletingUser(null);
      load(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제 실패');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleToggleActive = async (u: User) => {
    try {
      await usersApi.update(u.id, { isActive: !u.isActive });
      toast.success(u.isActive ? '비활성화되었습니다.' : '활성화되었습니다.');
      load(true);
    } catch {
      toast.error('처리 실패');
    }
  };

  const stats = useMemo(() => {
    const total = users.length;
    const active = users.filter((u) => u.isActive).length;
    const inactive = total - active;
    const admins = users.filter((u) =>
      ['SUPER_ADMIN', 'SHELTER_ADMIN', 'SHELTER_MANAGER'].includes(u.role)
    ).length;
    return { total, active, inactive, admins };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === 'active' && !u.isActive) return false;
      if (statusFilter === 'inactive' && u.isActive) return false;
      if (roleFilter && u.role !== roleFilter) return false;
      if (shelterFilter) {
        if (shelterFilter === '__none__') {
          if (u.shelterId) return false;
        } else if (u.shelterId !== shelterFilter) {
          return false;
        }
      }
      if (q) {
        const hay = [
          u.name,
          u.email,
          u.phone || '',
          (u as any).shelter?.name || '',
          roleLabels[u.role] || getRoleText(u.role),
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, searchQuery, roleFilter, shelterFilter, statusFilter, roleLabels]);

  const hasActiveFilters = Boolean(
    searchQuery.trim() || roleFilter || shelterFilter || statusFilter !== 'all'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setRoleFilter('');
    setShelterFilter('');
    setStatusFilter('all');
  };

  const getRoleLabel = (role: string) => roleLabels[role] || getRoleText(role);

  if (currentUser && !perms.user_view) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 py-20 px-6 text-center space-y-2">
        <Users className="w-12 h-12 mx-auto text-gray-300" />
        <h2 className="text-lg font-bold text-gray-900">접근 권한이 없습니다</h2>
        <p className="text-sm text-gray-500">사용자 관리 페이지에 접근할 권한이 없습니다.</p>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (loadError && users.length === 0) {
    return (
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center max-w-md mx-auto my-10">
        <div className="w-12 h-12 rounded-full bg-red-50 text-red-500 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 mb-1">목록을 불러올 수 없습니다</h2>
        <p className="text-sm text-gray-500 mb-4">{loadError}</p>
        <Button onClick={() => load()}>
          <RefreshCw className="w-4 h-4" />
          다시 시도
        </Button>
      </div>
    );
  }

  // --- SHELTER_MANAGER view ---
  if (isManager) {
    return (
      <div className="space-y-3.5 sm:space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 whitespace-nowrap">직원 관리</h1>
            <p className="hidden sm:block text-gray-500 text-sm mt-1">
              케어 직원 계정을 등록하고 활성화 상태를 관리합니다.
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => load(true)}
              disabled={isRefreshing}
              className="p-2 sm:p-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
              title="새로고침"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            </button>
            {perms.user_create && (
              <Button size="sm" className="sm:text-sm sm:px-4 sm:py-2" onClick={openCreate}>
                <Plus className="w-4 h-4" />
                직원 추가
              </Button>
            )}
          </div>
        </div>

        {/* KPI Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
              statusFilter === 'all'
                ? 'border-korean-300 ring-2 ring-korean-100 shadow-sm'
                : 'border-gray-100 shadow-sm hover:border-gray-200'
            }`}
          >
            <p className="text-[11px] sm:text-xs font-medium text-gray-500 whitespace-nowrap">전체</p>
            <p className="text-lg sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1">{stats.total}</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'active' ? 'all' : 'active')}
            className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
              statusFilter === 'active'
                ? 'border-emerald-300 ring-2 ring-emerald-100 shadow-sm'
                : 'border-gray-100 shadow-sm hover:border-gray-200'
            }`}
          >
            <p className="text-[11px] sm:text-xs font-medium text-emerald-600 whitespace-nowrap">활성</p>
            <p className="text-lg sm:text-2xl font-bold text-emerald-700 mt-0.5 sm:mt-1">{stats.active}</p>
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive')}
            className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
              statusFilter === 'inactive'
                ? 'border-gray-400 ring-2 ring-gray-100 shadow-sm'
                : 'border-gray-100 shadow-sm hover:border-gray-200'
            }`}
          >
            <p className="text-[11px] sm:text-xs font-medium text-gray-500 whitespace-nowrap">비활성</p>
            <p className="text-lg sm:text-2xl font-bold text-gray-700 mt-0.5 sm:mt-1">{stats.inactive}</p>
          </button>
        </div>

        {/* Search & Status Filter */}
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3.5 sm:p-4">
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="이름, 이메일, 전화번호 검색..."
                className="w-full pl-10 pr-9 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-lg"
                  aria-label="검색어 지우기"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1">
              {(
                [
                  { id: 'all', label: '전체' },
                  { id: 'active', label: '활성' },
                  { id: 'inactive', label: '비활성' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setStatusFilter(opt.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                    statusFilter === opt.id
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Mobile Card List */}
        <div className="sm:hidden space-y-3">
          {filteredUsers.map((u) => (
            <div
              key={u.id}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-sm font-bold flex-shrink-0">
                    {u.name?.[0] || '?'}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 truncate">{u.name}</p>
                    <p className="text-xs text-gray-500 truncate">{u.email}</p>
                  </div>
                </div>
                <Badge color={u.isActive ? 'green' : 'gray'} dot>
                  {u.isActive ? '활성' : '비활성'}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 pt-1 border-t border-gray-50">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-gray-400" />
                  {u.phone || '전화번호 없음'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-gray-400" />
                  {formatDate(u.createdAt)}
                </span>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => handleToggleActive(u)}
                  className={`w-full min-h-[38px] px-3 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 border transition-colors ${
                    u.isActive
                      ? 'border-red-100 bg-red-50/60 text-red-600 hover:bg-red-50'
                      : 'border-emerald-100 bg-emerald-50/60 text-emerald-700 hover:bg-emerald-50'
                  }`}
                >
                  {u.isActive ? <UserX className="w-3.5 h-3.5" /> : <UserCheck className="w-3.5 h-3.5" />}
                  {u.isActive ? '계정 비활성화' : '계정 활성화'}
                </button>
              </div>
            </div>
          ))}
          {filteredUsers.length === 0 && (
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 text-center py-12 px-4 text-gray-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm text-gray-500">
                {hasActiveFilters ? '검색 조건에 맞는 직원이 없습니다.' : '등록된 직원이 없습니다.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-3 text-xs font-medium text-korean-600 hover:underline"
                >
                  필터 초기화
                </button>
              )}
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50/80 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">이름</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">이메일</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">전화</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">등록일</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500">상태</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredUsers.map((u) => (
                <tr key={u.id} className="hover:bg-gray-50/70 transition-colors">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                        {u.name?.[0] || '?'}
                      </div>
                      <span className="text-sm font-medium text-gray-900">{u.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-sm text-gray-600">{u.email}</td>
                  <td className="px-5 py-3.5 text-sm text-gray-500">{u.phone || '-'}</td>
                  <td className="px-5 py-3.5 text-sm text-gray-500">{formatDate(u.createdAt)}</td>
                  <td className="px-5 py-3.5">
                    <Badge color={u.isActive ? 'green' : 'gray'} dot>
                      {u.isActive ? '활성' : '비활성'}
                    </Badge>
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className={`p-2 rounded-xl transition-colors ${
                          u.isActive
                            ? 'text-gray-400 hover:text-red-500 hover:bg-red-50'
                            : 'text-gray-400 hover:text-emerald-600 hover:bg-emerald-50'
                        }`}
                        title={u.isActive ? '비활성화' : '활성화'}
                      >
                        {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filteredUsers.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm text-gray-500">
                {hasActiveFilters ? '검색 조건에 맞는 직원이 없습니다.' : '등록된 직원이 없습니다.'}
              </p>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2.5 text-xs font-medium text-korean-600 hover:underline"
                >
                  필터 초기화
                </button>
              )}
            </div>
          )}
        </div>

        <Modal
          isOpen={showModal}
          onClose={() => setShowModal(false)}
          title="직원 추가"
          size="md"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setShowModal(false)}>
                취소
              </Button>
              <Button loading={isSaving} onClick={handleSave}>
                저장
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <Input
              label="이름 *"
              placeholder="예: 홍길동"
              value={formData.name}
              onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
            />
            <Input
              label="이메일 *"
              type="email"
              placeholder="name@example.com"
              value={formData.email}
              onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
            />
            <Input
              label="비밀번호 *"
              type="password"
              placeholder="초기 비밀번호 입력"
              value={formData.password}
              onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            />
            <Input
              label="전화번호"
              placeholder="010-0000-0000"
              value={formData.phone}
              onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
            />
            <div className="p-3 bg-teal-50 border border-teal-100 rounded-xl text-sm text-teal-800">
              역할: <span className="font-semibold">케어 직원</span> (케이지 이송 전용)
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  // --- SUPER_ADMIN / SHELTER_ADMIN view ---
  return (
    <div className="space-y-3.5 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-gray-900 whitespace-nowrap">사용자 관리</h1>
          <p className="hidden sm:block text-gray-500 text-sm mt-1">
            시스템 계정과 역할, 담당 보호소를 한 곳에서 관리합니다.
          </p>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          <button
            type="button"
            onClick={() => load(true)}
            disabled={isRefreshing}
            className="p-2 sm:p-2.5 rounded-xl border border-gray-200 bg-white text-gray-600 hover:bg-gray-50 transition-colors disabled:opacity-50"
            title="새로고침"
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          {activeTab === 'users' && perms.user_create && (
            <Button size="sm" className="sm:text-sm sm:px-4 sm:py-2" onClick={openCreate}>
              <Plus className="w-4 h-4" />
              사용자 추가
            </Button>
          )}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-4 gap-2 sm:gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter('all');
          }}
          className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
            activeTab === 'users' && statusFilter === 'all'
              ? 'border-korean-300 ring-2 ring-korean-100 shadow-sm'
              : 'border-gray-100 shadow-sm hover:border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-gray-500 whitespace-nowrap">전체</span>
            <span className="hidden sm:flex w-7 h-7 rounded-lg bg-korean-50 text-korean-600 items-center justify-center flex-shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1.5">{stats.total}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter(statusFilter === 'active' ? 'all' : 'active');
          }}
          className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
            activeTab === 'users' && statusFilter === 'active'
              ? 'border-emerald-300 ring-2 ring-emerald-100 shadow-sm'
              : 'border-gray-100 shadow-sm hover:border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-emerald-600 whitespace-nowrap">활성</span>
            <span className="hidden sm:flex w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 items-center justify-center flex-shrink-0">
              <UserCheck className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold text-emerald-700 mt-0.5 sm:mt-1.5">{stats.active}</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('users');
            setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive');
          }}
          className={`text-left bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border transition-all ${
            activeTab === 'users' && statusFilter === 'inactive'
              ? 'border-gray-400 ring-2 ring-gray-100 shadow-sm'
              : 'border-gray-100 shadow-sm hover:border-gray-200'
          }`}
        >
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-gray-500 whitespace-nowrap">비활성</span>
            <span className="hidden sm:flex w-7 h-7 rounded-lg bg-gray-100 text-gray-500 items-center justify-center flex-shrink-0">
              <UserX className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold text-gray-700 mt-0.5 sm:mt-1.5">{stats.inactive}</p>
        </button>

        <div className="bg-white rounded-xl sm:rounded-2xl p-2.5 sm:p-4 border border-gray-100 shadow-sm">
          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] sm:text-xs font-medium text-purple-600 whitespace-nowrap">관리자</span>
            <span className="hidden sm:flex w-7 h-7 rounded-lg bg-purple-50 text-purple-600 items-center justify-center flex-shrink-0">
              <Shield className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="text-lg sm:text-2xl font-bold text-gray-900 mt-0.5 sm:mt-1.5">{stats.admins}</p>
        </div>
      </div>

      {/* Segmented Tabs */}
      {isSuperAdmin && (
        <div className="grid grid-cols-2 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'users'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Users className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
            <span>사용자 목록</span>
            <span
              className={`text-[11px] px-1.5 py-0.5 rounded-full ${
                activeTab === 'users'
                  ? 'bg-korean-50 text-korean-700 font-semibold'
                  : 'bg-gray-200/70 text-gray-600'
              }`}
            >
              {users.length}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('settings')}
            className={`px-3 sm:px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-all flex items-center justify-center gap-1.5 whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            <Settings className="w-3.5 h-3.5 sm:w-4 sm:h-4 flex-shrink-0" />
            <span className="sm:hidden">역할 설정</span>
            <span className="hidden sm:inline">역할 표시명 설정</span>
          </button>
        </div>
      )}

      {activeTab === 'users' && (
        <>
          {/* Search & Filters */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col lg:flex-row gap-2.5">
              {/* Search */}
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="이름, 이메일, 전화번호, 보호소 검색..."
                  className="w-full pl-10 pr-9 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600 rounded-lg"
                    aria-label="검색어 지우기"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Dropdown Filters */}
              <div className="grid grid-cols-2 sm:flex gap-2.5">
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  aria-label="역할 필터"
                  className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm text-gray-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                >
                  <option value="">전체 역할</option>
                  {ALL_ROLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {getRoleLabel(opt.value)}
                    </option>
                  ))}
                </select>

                {shelters.length > 0 && (
                  <select
                    value={shelterFilter}
                    onChange={(e) => setShelterFilter(e.target.value)}
                    aria-label="보호소 필터"
                    className="px-3 py-2.5 bg-gray-50 border border-gray-200 rounded-xl text-base sm:text-sm text-gray-700 focus:bg-white focus:outline-none focus:ring-2 focus:ring-korean-500"
                  >
                    <option value="">전체 보호소</option>
                    <option value="__none__">미지정</option>
                    {shelters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="col-span-2 sm:col-span-1 grid grid-cols-3 sm:inline-flex gap-1 bg-gray-100 rounded-xl p-1">
                  {(
                    [
                      { id: 'all', label: '전체' },
                      { id: 'active', label: '활성' },
                      { id: 'inactive', label: '비활성' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setStatusFilter(opt.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                        statusFilter === opt.id
                          ? 'bg-white text-gray-900 shadow-sm'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-500">
                <span>
                  검색 결과 <strong className="text-gray-900">{filteredUsers.length}</strong>명 / 전체{' '}
                  {users.length}명
                </span>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-korean-600 hover:text-korean-700 font-medium"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  필터 초기화
                </button>
              </div>
            )}
          </div>

          {/* Mobile Card View */}
          <div className="sm:hidden space-y-3">
            {filteredUsers.map((u) => {
              const manageable = canManageUser(u);
              const isMe = u.id === currentUser?.id;
              return (
                <div
                  key={u.id}
                  className={`bg-white rounded-2xl shadow-sm border p-4 space-y-3 ${
                    !u.isActive ? 'border-gray-200/80 opacity-85' : 'border-gray-100'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${
                          roleAvatarClass[u.role] || 'bg-korean-100 text-korean-700'
                        }`}
                      >
                        {u.name?.[0] || '?'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <p className="text-sm font-semibold text-gray-900 truncate">{u.name}</p>
                          {isMe && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-korean-50 text-korean-700">
                              나
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <Badge color={roleBadgeColor[u.role] || 'gray'}>{getRoleLabel(u.role)}</Badge>
                          {(u as any).shelter?.name && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-gray-500 bg-gray-50 px-2 py-0.5 rounded-full border border-gray-100">
                              <Building2 className="w-3 h-3 text-gray-400" />
                              {(u as any).shelter.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <Badge color={u.isActive ? 'green' : 'gray'} dot>
                      {u.isActive ? '활성' : '비활성'}
                    </Badge>
                  </div>

                  <div className="space-y-1.5 text-xs text-gray-500 pt-2 border-t border-gray-50">
                    <div className="flex items-center gap-2 min-w-0">
                      <Mail className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                      <span className="truncate">{u.email}</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                      {u.phone && (
                        <span className="inline-flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-gray-400" />
                          {u.phone}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-gray-400" />
                        {formatDate(u.createdAt)}
                        {u.createdByName ? ` · ${u.createdByName}` : ''}
                      </span>
                    </div>
                  </div>

                  {manageable && (
                    <div className={`grid gap-1.5 pt-2 border-t border-gray-50 ${perms.user_delete ? 'grid-cols-3' : 'grid-cols-2'}`}>
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="min-h-[36px] px-2 py-1.5 rounded-xl border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                      >
                        <Edit3 className="w-3.5 h-3.5 flex-shrink-0" />
                        수정
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(u)}
                        className={`min-h-[36px] px-2 py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors ${
                          u.isActive
                            ? 'border-orange-200 bg-orange-50/70 text-orange-700 hover:bg-orange-50'
                            : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-50'
                        }`}
                      >
                        {u.isActive ? (
                          <UserX className="w-3.5 h-3.5 flex-shrink-0" />
                        ) : (
                          <UserCheck className="w-3.5 h-3.5 flex-shrink-0" />
                        )}
                        {u.isActive ? '비활성' : '활성화'}
                      </button>
                      {perms.user_delete && (
                        <button
                          type="button"
                          onClick={() => openDelete(u)}
                          className="min-h-[36px] px-2 py-1.5 rounded-xl border border-red-200 bg-red-50/60 text-red-600 hover:bg-red-50 text-xs font-medium flex items-center justify-center gap-1 whitespace-nowrap transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5 flex-shrink-0" />
                          삭제
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredUsers.length === 0 && (
              <div className="bg-white rounded-2xl shadow-sm border border-gray-100 text-center py-12 px-4 text-gray-400">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm text-gray-500">
                  {hasActiveFilters ? '조건에 맞는 사용자가 없습니다.' : '등록된 사용자가 없습니다.'}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-3 text-xs font-medium text-korean-600 hover:underline"
                  >
                    필터 초기화
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden sm:block bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50/80 border-b border-gray-100">
                  <tr>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">이름</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">이메일</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">역할</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">보호소</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">등록자</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">등록일</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500">상태</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-gray-500">작업</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filteredUsers.map((u) => {
                    const isMe = u.id === currentUser?.id;
                    return (
                      <tr
                        key={u.id}
                        className={`hover:bg-gray-50/70 transition-colors ${
                          !u.isActive ? 'bg-gray-50/30' : ''
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-2.5">
                            <div
                              className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                                roleAvatarClass[u.role] || 'bg-korean-100 text-korean-700'
                              }`}
                            >
                              {u.name?.[0] || '?'}
                            </div>
                            <div>
                              <div className="flex items-center gap-1.5">
                                <p className="text-sm font-medium text-gray-900">{u.name}</p>
                                {isMe && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-korean-50 text-korean-700">
                                    나
                                  </span>
                                )}
                              </div>
                              {u.phone && <p className="text-xs text-gray-400">{u.phone}</p>}
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-gray-600">{u.email}</td>
                        <td className="px-4 py-3.5">
                          <Badge color={roleBadgeColor[u.role] || 'gray'}>{getRoleLabel(u.role)}</Badge>
                        </td>
                        <td className="px-4 py-3.5 text-sm text-gray-500">
                          {(u as any).shelter?.name || '-'}
                        </td>
                        <td className="px-4 py-3.5 text-sm text-gray-500">
                          {u.createdByName || '-'}
                        </td>
                        <td className="px-4 py-3.5 text-sm text-gray-500 whitespace-nowrap">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <Badge color={u.isActive ? 'green' : 'gray'} dot>
                            {u.isActive ? '활성' : '비활성'}
                          </Badge>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex justify-end gap-1">
                            {canManageUser(u) && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEdit(u)}
                                  className="p-2 text-gray-400 hover:text-korean-600 hover:bg-korean-50 rounded-xl transition-colors"
                                  title="수정"
                                >
                                  <Edit3 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleToggleActive(u)}
                                  className={`p-2 rounded-xl transition-colors ${
                                    u.isActive
                                      ? 'text-gray-400 hover:text-orange-500 hover:bg-orange-50'
                                      : 'text-gray-400 hover:text-emerald-600 hover:bg-emerald-50'
                                  }`}
                                  title={u.isActive ? '비활성화' : '활성화'}
                                >
                                  {u.isActive ? (
                                    <UserX className="w-4 h-4" />
                                  ) : (
                                    <UserCheck className="w-4 h-4" />
                                  )}
                                </button>
                                {perms.user_delete && (
                                  <button
                                    type="button"
                                    onClick={() => openDelete(u)}
                                    className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-colors"
                                    title="삭제"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {filteredUsers.length === 0 && (
              <div className="text-center py-12 text-gray-400">
                <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
                <p className="text-sm text-gray-500">
                  {hasActiveFilters ? '조건에 맞는 사용자가 없습니다.' : '등록된 사용자가 없습니다.'}
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="mt-2.5 text-xs font-medium text-korean-600 hover:underline"
                  >
                    필터 초기화
                  </button>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'settings' && isSuperAdmin && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">역할 표시명 편집</h2>
            <p className="text-sm text-gray-500 mt-1">
              시스템 전체에 표시되는 역할 배지 이름을 원하는 명칭으로 변경할 수 있습니다.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Object.keys(DEFAULT_ROLE_LABELS).map((roleKey) => (
              <div
                key={roleKey}
                className="p-3.5 rounded-xl border border-gray-100 bg-gray-50/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-medium text-gray-500">{roleKey}</span>
                  <Badge color={roleBadgeColor[roleKey] || 'gray'}>
                    {roleLabels[roleKey] || DEFAULT_ROLE_LABELS[roleKey]}
                  </Badge>
                </div>
                <input
                  type="text"
                  value={roleLabels[roleKey] || ''}
                  onChange={(e) => setRoleLabels((p) => ({ ...p, [roleKey]: e.target.value }))}
                  placeholder={DEFAULT_ROLE_LABELS[roleKey]}
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                />
              </div>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-gray-100">
            <Button loading={isSavingSettings} onClick={handleSaveSettings}>
              변경사항 저장
            </Button>
            <Button
              variant="ghost"
              onClick={() => setRoleLabels({ ...DEFAULT_ROLE_LABELS })}
            >
              <RotateCcw className="w-4 h-4" />
              기본값 복원
            </Button>
          </div>
        </div>
      )}

      {/* Create/Edit Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editing ? '사용자 수정' : '사용자 추가'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowModal(false)}>
              취소
            </Button>
            <Button loading={isSaving} onClick={handleSave}>
              저장
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="이름 *"
            placeholder="예: 김케어"
            value={formData.name}
            onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
          />
          <Input
            label="이메일 *"
            type="email"
            placeholder="name@example.com"
            value={formData.email}
            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
          />
          <Input
            label={editing ? '새 비밀번호 (변경 시에만 입력)' : '비밀번호 *'}
            type="password"
            placeholder={editing ? '변경하지 않으려면 비워두세요' : '비밀번호 입력'}
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
          />
          <Input
            label="전화번호"
            placeholder="010-0000-0000"
            value={formData.phone}
            onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
          />
          <Select
            label="역할"
            value={formData.role}
            onChange={(e) => setFormData((p) => ({ ...p, role: e.target.value }))}
            disabled={Boolean(editing && !isSuperAdmin)}
            options={ALL_ROLE_OPTIONS.filter((opt) => {
              if (currentUser?.role === UserRole.SUPER_ADMIN) return true;
              const myRank = ROLE_RANK[currentUser?.role || ''] ?? 99;
              const optRank = ROLE_RANK[opt.value] ?? 99;
              return optRank > myRank;
            }).map((opt) => ({
              value: opt.value,
              label: getRoleLabel(opt.value),
            }))}
          />
          <Select
            label="담당 보호소"
            value={formData.shelterId}
            onChange={(e) => setFormData((p) => ({ ...p, shelterId: e.target.value }))}
            disabled={Boolean(editing && !isSuperAdmin)}
            placeholder="보호소 선택 (선택사항)"
            options={shelters.map((s) => ({ value: s.id, label: s.name }))}
          />
        </div>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false);
          setDeletingUser(null);
        }}
        title="사용자 삭제"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setShowDeleteModal(false);
                setDeletingUser(null);
              }}
            >
              취소
            </Button>
            <Button variant="danger" loading={isDeleting} onClick={handleDelete}>
              삭제
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-gray-600">
            아래 사용자 계정을 영구 삭제하시겠습니까?
          </p>
          {deletingUser && (
            <div className="p-3 rounded-xl bg-red-50/70 border border-red-100 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-gray-900">{deletingUser.name}</span>
                <Badge color={roleBadgeColor[deletingUser.role] || 'gray'}>
                  {getRoleLabel(deletingUser.role)}
                </Badge>
              </div>
              <p className="text-xs text-gray-500">{deletingUser.email}</p>
            </div>
          )}
          <p className="text-xs text-red-500">이 작업은 되돌릴 수 없습니다.</p>
        </div>
      </Modal>
    </div>
  );
}
