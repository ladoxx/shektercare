'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { sheltersApi, usersApi } from '@/lib/api';
import { Shelter, User, UserRole } from '@/types';
import { useAuth } from '@/lib/auth';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import LoadingSpinner from '@/components/ui/LoadingSpinner';
import { Building2, Plus, Search, Edit3, Trash2, ChevronRight, MapPin } from 'lucide-react';
import toast from 'react-hot-toast';

export default function SheltersPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingShelter, setEditingShelter] = useState<Shelter | null>(null);
  const [formData, setFormData] = useState({ name: '', address: '', description: '', managerId: '' });
  const [isSaving, setIsSaving] = useState(false);

  const isAdmin = user?.role === UserRole.SUPER_ADMIN || user?.role === UserRole.SHELTER_ADMIN;
  const isStaffOrManager = user?.role === UserRole.STAFF || user?.role === UserRole.SHELTER_MANAGER;

  const load = async () => {
    try {
      const [shelterData, userData] = await Promise.all([
        sheltersApi.getAll(),
        isAdmin ? usersApi.getAll() : Promise.resolve([]),
      ]);
      setShelters(shelterData);
      setUsers(userData);
      // STAFF/MANAGER: auto-redirect to their single shelter
      if (isStaffOrManager && shelterData.length === 1) {
        router.replace(`/shelter/shelters/${shelterData[0].id}`);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const openCreate = () => {
    setEditingShelter(null);
    setFormData({ name: '', address: '', description: '', managerId: '' });
    setShowModal(true);
  };

  const openEdit = (shelter: Shelter) => {
    setEditingShelter(shelter);
    setFormData({
      name: shelter.name,
      address: shelter.address || '',
      description: shelter.description || '',
      managerId: shelter.managerId || '',
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!formData.name) { toast.error('이름을 입력하세요'); return; }
    setIsSaving(true);
    try {
      if (editingShelter) {
        await sheltersApi.update(editingShelter.id, formData);
        toast.success('수정되었습니다.');
      } else {
        await sheltersApi.create(formData);
        toast.success('보호소가 추가되었습니다.');
      }
      setShowModal(false);
      load();
    } catch {
      toast.error('저장에 실패했습니다.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('삭제하시겠습니까?')) return;
    try {
      await sheltersApi.delete(id);
      toast.success('삭제되었습니다.');
      load();
    } catch {
      toast.error('삭제에 실패했습니다.');
    }
  };

  const filtered = shelters.filter(s =>
    s.name.toLowerCase().includes(search.toLowerCase()) ||
    (s.address || '').toLowerCase().includes(search.toLowerCase())
  );

  if (isLoading) return <div className="flex items-center justify-center py-20"><LoadingSpinner size="lg" text="로딩 중..." /></div>;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">보호소 관리</h1>
          <p className="text-gray-500 text-sm mt-1">총 {shelters.length}개 보호소</p>
        </div>
        {isAdmin && (
          <Button onClick={openCreate}>
            <Plus className="w-4 h-4" />
            보호소 추가
          </Button>
        )}
      </div>

      {/* Search */}
      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          className="w-full border border-gray-300 rounded-xl pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
          placeholder="보호소 검색..."
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {/* Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map(shelter => (
          <div key={shelter.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow">
            <div className="p-5">
              <div className="flex items-start justify-between mb-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 bg-korean-100 rounded-xl flex items-center justify-center">
                    <Building2 className="w-5 h-5 text-korean-600" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-gray-900">{shelter.name}</h3>
                    {shelter.address && (
                      <p className="text-xs text-gray-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="w-3 h-3" />
                        {shelter.address}
                      </p>
                    )}
                  </div>
                </div>
                {isAdmin && (
                  <div className="flex gap-1">
                    <button onClick={() => openEdit(shelter)} className="p-1.5 text-gray-400 hover:text-korean-600 hover:bg-korean-50 rounded-lg">
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => handleDelete(shelter.id)} className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
              {shelter.description && (
                <p className="text-sm text-gray-500 mb-3 line-clamp-2">{shelter.description}</p>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <p className="text-xl font-bold text-gray-900">{shelter._count?.dogs || 0}</p>
                  <p className="text-xs text-gray-500">강아지</p>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <p className="text-xl font-bold text-gray-900">{shelter.sections?.length || 0}</p>
                  <p className="text-xs text-gray-500">구역</p>
                </div>
              </div>
              {shelter.manager && (
                <p className="text-xs text-gray-400 mt-3">담당자: {shelter.manager.name}</p>
              )}
            </div>
            <Link
              href={`/shelter/shelters/${shelter.id}`}
              className="block px-5 py-3 bg-gray-50 border-t border-gray-100 text-sm text-korean-600 font-medium flex items-center gap-1 hover:bg-korean-50 transition-colors"
            >
              자세히 보기 <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        ))}
      </div>

      {filtered.length === 0 && (
        <div className="text-center py-16 text-gray-400">
          <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>보호소가 없습니다.</p>
        </div>
      )}

      {/* Modal */}
      <Modal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        title={editingShelter ? '보호소 수정' : '보호소 추가'}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShowModal(false)}>취소</Button>
            <Button loading={isSaving} onClick={handleSave}>저장</Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Input
            label="보호소 이름 *"
            value={formData.name}
            onChange={e => setFormData(p => ({ ...p, name: e.target.value }))}
          />
          <Input
            label="주소"
            value={formData.address}
            onChange={e => setFormData(p => ({ ...p, address: e.target.value }))}
          />
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">설명</label>
            <textarea
              rows={3}
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={formData.description}
              onChange={e => setFormData(p => ({ ...p, description: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">담당자</label>
            <select
              className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
              value={formData.managerId}
              onChange={e => setFormData(p => ({ ...p, managerId: e.target.value }))}
            >
              <option value="">담당자 선택</option>
              {users.filter(u => u.role === UserRole.SHELTER_MANAGER || u.role === UserRole.SHELTER_ADMIN).map(u => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          </div>
        </div>
      </Modal>
    </div>
  );
}
