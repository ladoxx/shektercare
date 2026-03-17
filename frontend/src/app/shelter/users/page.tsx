'use client';

import React, { useEffect, useState } from 'react';
import { usersApi, sheltersApi } from '@/lib/api';
import { User, UserRole, Shelter } from '@/types';
import { useAuth } from '@/lib/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import Modal from '@/components/ui/Modal';
import Badge from '@/components/ui/Badge';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Users, Plus, Edit3, UserX, UserCheck } from 'lucide-react';
import { getRoleText, getRoleColor } from '@/lib/utils';
import toast from 'react-hot-toast';
import { useRouter } from 'next/navigation';

const ROLE_OPTIONS = [
  { value: 'SUPER_ADMIN', label: '최고 관리자' },
  { value: 'SHELTER_ADMIN', label: '보호소 관리자' },
  { value: 'SHELTER_MANAGER', label: '보호소 매니저' },
  { value: 'ADOPTION_TEAM', label: '입양팀' },
  { value: 'READ_ONLY', label: '읽기 전용' },
];

const roleBadgeColor: Record<string, 'purple' | 'blue' | 'green' | 'yellow' | 'gray'> = {
  SUPER_ADMIN: 'purple',
  SHELTER_ADMIN: 'blue',
  SHELTER_MANAGER: 'green',
  ADOPTION_TEAM: 'yellow',
  READ_ONLY: 'gray',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<User | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', phone: '', role: 'READ_ONLY', shelterId: '',
  });

  const isAdmin = currentUser?.role === UserRole.SUPER_ADMIN || currentUser?.role === UserRole.SHELTER_ADMIN;

  useEffect(() => {
    if (!isAdmin) { router.push('/shelter/dashboard'); return; }
    load();
    sheltersApi.getAll().then(setShelters).catch(console.error);
  }, []);

  const load = async () => {
    try {
      const data = await usersApi.getAll();
      setUsers(data);
    } catch { toast.error('데이터 로드 실패'); }
    finally { setIsLoading(false); }
  };

  const openCreate = () => {
    setEditing(null);
    setFormData({ name: '', email: '', password: '', phone: '', role: 'READ_ONLY', shelterId: '' });
    setShowModal(true);
  };

  const openEdit = (u: User) => {
    setEditing(u);
    setFormData({ name: u.name, email: u.email, password: '', phone: u.phone || '', role: u.role, shelterId: u.shelterId || '' });
    setShowModal(true);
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

  const handleToggleActive = async (u: User) => {
    try {
      await usersApi.update(u.id, { isActive: !u.isActive });
      toast.success(u.isActive ? '비활성화되었습니다.' : '활성화되었습니다.');
      load();
    } catch { toast.error('처리 실패'); }
  };

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" /></div>;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">사용자 관리</h1>
          <p className="text-gray-500 text-sm mt-1">총 {users.length}명</p>
        </div>
        <Button onClick={openCreate}><Plus className="w-4 h-4" />사용자 추가</Button>
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이름</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">이메일</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">전화</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">역할</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">보호소</th>
              <th className="text-left px-5 py-3 text-xs font-medium text-gray-500">상태</th>
              <th className="text-right px-5 py-3 text-xs font-medium text-gray-500">작업</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {users.map(u => (
              <tr key={u.id} className="hover:bg-gray-50 transition-colors">
                <td className="px-5 py-3">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-korean-100 text-korean-700 flex items-center justify-center text-xs font-bold">
                      {u.name[0]}
                    </div>
                    <span className="text-sm font-medium text-gray-900">{u.name}</span>
                  </div>
                </td>
                <td className="px-5 py-3 text-sm text-gray-500">{u.email}</td>
                <td className="px-5 py-3 text-sm text-gray-500">{u.phone || '-'}</td>
                <td className="px-5 py-3">
                  <Badge color={roleBadgeColor[u.role] || 'gray'}>{getRoleText(u.role)}</Badge>
                </td>
                <td className="px-5 py-3 text-sm text-gray-500">{(u as any).shelter?.name || '-'}</td>
                <td className="px-5 py-3">
                  <Badge color={u.isActive ? 'green' : 'gray'} dot>
                    {u.isActive ? '활성' : '비활성'}
                  </Badge>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">
                    <button
                      onClick={() => openEdit(u)}
                      className="p-1.5 text-gray-400 hover:text-korean-600 hover:bg-korean-50 rounded-lg"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleToggleActive(u)}
                      className={`p-1.5 rounded-lg ${u.isActive ? 'text-gray-400 hover:text-red-500 hover:bg-red-50' : 'text-gray-400 hover:text-green-600 hover:bg-green-50'}`}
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
            <p>사용자가 없습니다.</p>
          </div>
        )}
      </div>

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
            options={ROLE_OPTIONS}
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
    </div>
  );
}
