'use client';

import React, { useEffect, useState } from 'react';
import { usersApi, sheltersApi, contentApi } from '@/lib/api';
import { User, UserRole, Shelter } from '@/types';
import { useAuth } from '@/lib/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Users, Plus, Edit3, UserX, UserCheck, Trash2, Settings } from 'lucide-react';
import { getRoleText, getRoleColor, formatDate } from '@/lib/utils';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';

const ROLE_RANK: Record<string, number> = {
  SUPER_ADMIN: 1, SHELTER_ADMIN: 2, SHELTER_MANAGER: 3, ADOPTION_TEAM: 4, READ_ONLY: 5, STAFF: 5,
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
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [editing, setEditing] = useState<User | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [activeTab, setActiveTab] = useState<'users' | 'settings'>('users');
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', phone: '', role: 'READ_ONLY', shelterId: '',
  });

  // System settings (SUPER_ADMIN only)
  const [settingsRecordId, setSettingsRecordId] = useState<string | null>(null);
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
    if (!isAdminOrAbove && !isManager) {
      router.push('/shelter/dashboard');
      return;
    }
    load();
    loadSettings();
    if (isAdminOrAbove) {
      sheltersApi.getAll().then(setShelters).catch(console.error);
    }
  }, []);

  const load = async () => {
    try {
      const data = await usersApi.getAll();
      setUsers(data);
    } catch { toast.error('데이터 로드 실패'); }
    finally { setIsLoading(false); }
  };

  const loadSettings = async () => {
    try {
      // Use getAllAuth for SUPER_ADMIN (needs record ID for saving), getAll for others
      const data = isSuperAdmin ? await contentApi.getAllAuth() : await contentApi.getAll();
      const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
      if (raw) {
        if (isSuperAdmin) setSettingsRecordId(raw.id);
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
        setSettingsRecordId(raw.id);
      } else {
        // app_settings 레코드가 없으면 새로 생성
        await contentApi.create({
          section: 'app_settings',
          title: 'App Settings',
          content: JSON.stringify({ roleLabels }),
          isVisible: false,
        });
        await loadSettings();
      }
      toast.success('역할 이름이 저장되었습니다.');
    } catch { toast.error('저장 실패'); }
    finally { setIsSavingSettings(false); }
  };

  const openCreate = () => {
    setEditing(null);
    setFormData({ name: '', email: '', password: '', phone: '', role: isManager ? 'STAFF' : 'READ_ONLY', shelterId: '' });
    setShowModal(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setFormData({ name: u.name, email: u.email, password: '', phone: u.phone || '', role: u.role, shelterId: u.shelterId || '' });
    setShowModal(true);
  };

  const openDelete = (u: User) => {
    setDeletingUser(u);
    setShowDeleteModal(true);
  };

  const handleSave = async () => {
    if (!formData.name || !formData.email) { toast.error('이름과 이메일은 필수입니다.'); return; }
    if (!editing && !formData.password) { toast.error('비밀번호를 입력하세요.'); return; }
    setIsSaving(true);
    try {
      const data: any = { ...formData };
      if (!data.password) delete data.password;
      if (!data.shelterId) data.shelterId = null;
      if (editing) {
        await usersApi.update(editing.id, data);
        toast.success('수정되었습니다.');
      } else {
        await usersApi.create(data);
        toast.success('사용자가 추가되었습니다.');
      }
      setShowModal(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '저장 실패');
    } finally { setIsSaving(false); }
  };

  const handleDelete = async () => {
    if (!deletingUser) return;
    setIsDeleting(true);
    try {
      await usersApi.delete(deletingUser.id);
      toast.success('사용자가 삭제되었습니다.');
      setShowDeleteModal(false);
      setDeletingUser(null);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '삭제 실패');
    } finally { setIsDeleting(false); }
  };

  const handleToggleActive = async (u: User) => {
    try {
      await usersApi.update(u.id, { isActive: !u.isActive });
      toast.success(u.isActive ? '비활성화되었습니다.' : '활성화되었습니다.');
      load();
    } catch { toast.error('처리 실패'); }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" /></div>;

  // --- SHELTER_MANAGER view ---
  if (isManager) {
    return (
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">직원 관리</h1>
            <p className="text-gray-500 text-sm mt-1">총 {users.length}명 (케어 직원)</p>
          </div>
          <Button onClick={openCreate}><Plus className="w-4 h-4" />직원 추가</Button>
        </div>

        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이름</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이메일</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">전화</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">등록일</th>
                <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
                <th className="text-right px-5 py-3 text-xs font-medium text-gray-500">작업</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map(u => (
                <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-5 py-3">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-xs font-bold">
                        {u.name[0]}
                      </div>
                      <span className="text-sm font-medium text-gray-900">{u.name}</span>
                    </div>
                  </td>
                  <td className="px-5 py-3 text-sm text-gray-500">{u.email}</td>
                  <td className="px-5 py-3 text-sm text-gray-500">{u.phone || '-'}</td>
                  <td className="px-5 py-3 text-sm text-gray-500">{formatDate(u.createdAt)}</td>
                  <td className="px-5 py-3">
                    <Badge color={u.isActive ? 'green' : 'gray'} dot>{u.isActive ? '활성' : '비활성'}</Badge>
                  </td>
                  <td className="px-5 py-3">
                    <div className="flex justify-end gap-2">
                      <button
                        onClick={() => handleToggleActive(u)}
                        className={`p-1.5 rounded-lg ${u.isActive ? 'text-gray-400 hover:text-red-500 hover:bg-red-50' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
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
          {users.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>직원이 없습니다.</p>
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
              <Button variant="ghost" onClick={() => setShowModal(false)}>취소</Button>
              <Button loading={isSaving} onClick={handleSave}>저장</Button>
            </div>
          }
        >
          <div className="space-y-4">
            <Input label="이름 *" value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} />
            <Input label="이메일 *" type="email" value={formData.email} onChange={e => setFormData(p => ({ ...p, email: e.target.value }))} />
            <Input label="비밀번호 *" type="password" value={formData.password} onChange={e => setFormData(p => ({ ...p, password: e.target.value }))} />
            <Input label="전화번호" value={formData.phone} onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))} />
            <div className="p-3 bg-teal-50 rounded-lg text-sm text-teal-700">역할: 케어 직원 (케이지 이송 전용)</div>
          </div>
        </Modal>
      </div>
    );
  }

  // --- SUPER_ADMIN / SHELTER_ADMIN view ---
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">사용자 관리</h1>
          <p className="text-gray-500 text-sm mt-1">총 {users.length}명</p>
        </div>
        {activeTab === 'users' && (
          <Button onClick={openCreate}><Plus className="w-4 h-4" />사용자 추가</Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-gray-200">
        <button
          onClick={() => setActiveTab('users')}
          className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors ${activeTab === 'users' ? 'text-korean-600 border-b-2 border-korean-600' : 'text-gray-500 hover:text-gray-700'}`}
        >
          사용자 목록
        </button>
        {isSuperAdmin && (
          <button
            onClick={() => setActiveTab('settings')}
            className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors flex items-center gap-1.5 ${activeTab === 'settings' ? 'text-korean-600 border-b-2 border-korean-600' : 'text-gray-500 hover:text-gray-700'}`}
          >
            <Settings className="w-3.5 h-3.5" />
            시스템 설정
          </button>
        )}
      </div>

      {activeTab === 'users' && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">이름</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">이메일</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">역할</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">보호소</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">등록자</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">등록일</th>
                  <th className="text-left px-4 py-3 text-xs font-medium text-gray-500">상태</th>
                  <th className="text-right px-4 py-3 text-xs font-medium text-gray-500">작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {users.map(u => (
                  <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="w-7 h-7 rounded-full bg-korean-100 text-korean-700 flex items-center justify-center text-xs font-bold flex-shrink-0">
                          {u.name[0]}
                        </div>
                        <div>
                          <p className="text-sm font-medium text-gray-900">{u.name}</p>
                          <p className="text-xs text-gray-400">{u.phone || ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{u.email}</td>
                    <td className="px-4 py-3">
                      <Badge color={roleBadgeColor[u.role] || 'gray'}>{roleLabels[u.role] || getRoleText(u.role)}</Badge>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">{(u as any).shelter?.name || '-'}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{u.createdByName || '-'}</td>
                    <td className="px-4 py-3 text-sm text-gray-500">{formatDate(u.createdAt)}</td>
                    <td className="px-4 py-3">
                      <Badge color={u.isActive ? 'green' : 'gray'} dot>{u.isActive ? '활성' : '비활성'}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        {canManageUser(u) && (
                          <button
                            onClick={() => openEdit(u)}
                            className="p-1.5 text-gray-400 hover:text-korean-600 hover:bg-korean-50 rounded-lg"
                            title="수정"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        {canManageUser(u) && (
                          <button
                            onClick={() => handleToggleActive(u)}
                            className={`p-1.5 rounded-lg ${u.isActive ? 'text-gray-400 hover:text-orange-500 hover:bg-orange-50' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
                            title={u.isActive ? '비활성화' : '활성화'}
                          >
                            {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                          </button>
                        )}
                        {canManageUser(u) && (
                          <button
                            onClick={() => openDelete(u)}
                            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg"
                            title="삭제"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {users.length === 0 && (
            <div className="text-center py-12 text-gray-400">
              <Users className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p>사용자가 없습니다.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'settings' && isSuperAdmin && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 mb-1">역할 표시명 편집</h2>
            <p className="text-sm text-gray-500">각 역할의 표시 이름을 변경할 수 있습니다.</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {Object.keys(DEFAULT_ROLE_LABELS).map(roleKey => (
              <div key={roleKey}>
                <label className="block text-xs font-medium text-gray-500 mb-1">{roleKey}</label>
                <input
                  type="text"
                  value={roleLabels[roleKey] || ''}
                  onChange={e => setRoleLabels(p => ({ ...p, [roleKey]: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-korean-400"
                />
              </div>
            ))}
          </div>
          <div className="flex items-center gap-3 pt-2">
            <Button loading={isSavingSettings} onClick={handleSaveSettings}>저장</Button>
            <Button variant="ghost" onClick={() => setRoleLabels({ ...DEFAULT_ROLE_LABELS })}>기본값 복원</Button>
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
            <Button variant="ghost" onClick={() => setShowModal(false)}>취소</Button>
            <Button loading={isSaving} onClick={handleSave}>저장</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input label="이름 *" value={formData.name} onChange={e => setFormData(p => ({ ...p, name: e.target.value }))} />
          <Input label="이메일 *" type="email" value={formData.email} onChange={e => setFormData(p => ({ ...p, email: e.target.value }))} />
          <Input
            label={editing ? '새 비밀번호 (변경 시에만)' : '비밀번호 *'}
            type="password"
            value={formData.password}
            onChange={e => setFormData(p => ({ ...p, password: e.target.value }))}
          />
          <Input label="전화번호" value={formData.phone} onChange={e => setFormData(p => ({ ...p, phone: e.target.value }))} />
          <Select
            label="역할"
            value={formData.role}
            onChange={e => setFormData(p => ({ ...p, role: e.target.value }))}
            options={ALL_ROLE_OPTIONS.filter(opt => {
              if (currentUser?.role === UserRole.SUPER_ADMIN) return true; // 모든 역할 선택 가능
              const myRank = ROLE_RANK[currentUser?.role || ''] ?? 99;
              const optRank = ROLE_RANK[opt.value] ?? 99;
              return optRank > myRank;
            })}
          />
          <Select
            label="담당 보호소"
            value={formData.shelterId}
            onChange={e => setFormData(p => ({ ...p, shelterId: e.target.value }))}
            placeholder="보호소 선택 (선택사항)"
            options={shelters.map(s => ({ value: s.id, label: s.name }))}
          />
        </div>
      </Modal>

      {/* Delete Confirm Modal */}
      <Modal
        isOpen={showDeleteModal}
        onClose={() => { setShowDeleteModal(false); setDeletingUser(null); }}
        title="사용자 삭제"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => { setShowDeleteModal(false); setDeletingUser(null); }}>취소</Button>
            <Button variant="danger" loading={isDeleting} onClick={handleDelete}>삭제</Button>
          </div>
        }
      >
        <p className="text-sm text-gray-600">
          <span className="font-semibold text-gray-900">{deletingUser?.name}</span> 사용자를 영구 삭제하시겠습니까?
          <br />
          <span className="text-red-500 text-xs mt-1 block">이 작업은 되돌릴 수 없습니다.</span>
        </p>
      </Modal>
    </div>
  );
}
