'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import api, { authApi, contentApi } from '@/lib/api';
import { Eye, EyeOff, KeyRound, User, Pencil, Smartphone, Download } from 'lucide-react';
import toast from 'react-hot-toast';

const DEFAULT_ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '시스템 관리자',
  SHELTER_ADMIN: '보호소 관리자',
  SHELTER_MANAGER: '보호소 매니저',
  ADOPTION_TEAM: '입양팀',
  READ_ONLY: '읽기 전용',
  STAFF: '케어 직원',
};

export default function ProfilePage() {
  const { user, updateUser } = useAuth();

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [roleLabels, setRoleLabels] = useState<Record<string, string>>(DEFAULT_ROLE_LABELS);

  // 계정 정보 편집
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // 모바일 앱 다운로드 정보 (SUPER_ADMIN이 시스템 관리에서 설정)
  const [mobileApp, setMobileApp] = useState<{
    version?: string;
    releaseNotes?: string;
    downloadUrl?: string;
    iosUrl?: string;
    showDownloadSection?: boolean;
  } | null>(null);

  useEffect(() => {
    contentApi.getAll().then((data: any) => {
      const raw = (data.content || []).find((c: any) => c.section === 'app_settings');
      if (raw) {
        try {
          const parsed = JSON.parse(raw.content || '{}');
          if (parsed.roleLabels) setRoleLabels({ ...DEFAULT_ROLE_LABELS, ...parsed.roleLabels });
        } catch {}
      }
    }).catch(() => {});

    api.get('/system/mobile-version').then((res) => {
      if (res.data) setMobileApp(res.data);
    }).catch(() => {});
  }, []);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim() || !editEmail.trim()) {
      toast.error('이름과 이메일을 입력하세요.');
      return;
    }
    setIsSavingProfile(true);
    try {
      const data = await authApi.updateProfile({
        name: editName.trim(),
        email: editEmail.trim(),
      });
      updateUser({ name: data.name, email: data.email });
      toast.success('계정 정보가 업데이트되었습니다.');
      setIsEditingProfile(false);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || '오류가 발생했습니다.');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error('새 비밀번호가 일치하지 않습니다.');
      return;
    }
    if (newPassword.length < 8) {
      toast.error('새 비밀번호는 최소 8자 이상이어야 합니다.');
      return;
    }
    setIsLoading(true);
    try {
      await authApi.changePassword({ currentPassword, newPassword });
      toast.success('비밀번호가 변경되었습니다.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err.message || '오류가 발생했습니다.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto space-y-6">
      <h1 className="text-xl font-bold text-gray-900">내 프로필</h1>

      {/* 계정 정보 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-korean-100 rounded-full flex items-center justify-center">
              <User className="w-7 h-7 text-korean-600" />
            </div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">{user?.name}</p>
              <p className="text-gray-500 text-sm">{user?.email}</p>
              {user?.phone && <p className="text-gray-400 text-xs mt-0.5">{user.phone}</p>}
            </div>
          </div>
          {!isEditingProfile && (
            <button
              onClick={() => { setEditName(user?.name || ''); setEditEmail(user?.email || ''); setIsEditingProfile(true); }}
              className="flex items-center gap-1.5 text-sm text-korean-600 hover:text-korean-700 font-medium px-3 py-1.5 rounded-lg hover:bg-korean-50 transition-colors"
            >
              <Pencil className="w-3.5 h-3.5" />
              편집
            </button>
          )}
        </div>

        {isEditingProfile && (
          <form onSubmit={handleProfileSave} className="mb-4 space-y-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">이름</label>
              <input
                type="text"
                required
                value={editName}
                onChange={e => setEditName(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">이메일</label>
              <input
                type="email"
                required
                value={editEmail}
                onChange={e => setEditEmail(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="submit"
                disabled={isSavingProfile}
                className="flex-1 bg-korean-600 hover:bg-korean-700 text-white text-sm font-semibold py-2.5 rounded-xl transition-colors disabled:opacity-50"
              >
                {isSavingProfile ? '저장 중...' : '저장'}
              </button>
              <button
                type="button"
                onClick={() => setIsEditingProfile(false)}
                className="flex-1 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-semibold py-2.5 rounded-xl transition-colors"
              >
                취소
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="bg-gray-50 rounded-xl px-4 py-3">
            <p className="text-gray-400 text-xs mb-1">역할</p>
            <p className="font-medium text-gray-700">{user?.role ? (roleLabels[user.role] || user.role) : ''}</p>
          </div>
          {user?.shelter && (
            <div className="bg-gray-50 rounded-xl px-4 py-3">
              <p className="text-gray-400 text-xs mb-1">보호소</p>
              <p className="font-medium text-gray-700">{user.shelter.name}</p>
            </div>
          )}
        </div>
      </div>

      {/* 비밀번호 변경 */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
        <div className="flex items-center gap-2 mb-5">
          <KeyRound className="w-5 h-5 text-korean-600" />
          <h2 className="font-semibold text-gray-900">비밀번호 변경</h2>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">현재 비밀번호</label>
            <div className="relative">
              <input
                type={showCurrent ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm pr-12 focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                placeholder="현재 비밀번호"
              />
              <button
                type="button"
                onClick={() => setShowCurrent(!showCurrent)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">새 비밀번호</label>
            <div className="relative">
              <input
                type={showNew ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm pr-12 focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                placeholder="최소 8자 이상"
              />
              <button
                type="button"
                onClick={() => setShowNew(!showNew)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
              >
                {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1.5">새 비밀번호 확인</label>
            <input
              type={showNew ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={e => setConfirmPassword(e.target.value)}
              className="w-full border border-gray-300 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              placeholder="비밀번호를 다시 입력하세요"
            />
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-korean-600 hover:bg-korean-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
          >
            {isLoading ? (
              <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : (
              <KeyRound className="w-5 h-5" />
            )}
            {isLoading ? '변경 중...' : '비밀번호 변경'}
          </button>
        </form>
      </div>

      {/* CARE 모바일 앱 다운로드 */}
      {mobileApp?.showDownloadSection !== false && (mobileApp?.downloadUrl || mobileApp?.iosUrl) && (
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-xl bg-gradient-to-br from-[#23266d] to-[#14b8a6] text-white flex items-center justify-center flex-shrink-0 shadow-sm">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-gray-900">CARE 모바일 앱 다운로드</h2>
                {mobileApp.version && (
                  <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-100">
                    v{mobileApp.version}
                  </span>
                )}
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {mobileApp.releaseNotes || '직원 · 관리자 전용 보호소 통합 관리 앱'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {mobileApp.downloadUrl && (
              <a
                href={mobileApp.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[160px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2d3082] hover:bg-[#1e2163] text-white text-sm font-semibold transition-colors shadow-sm"
              >
                <Download className="w-4 h-4" />
                Android 앱 다운로드 (APK)
              </a>
            )}
            {mobileApp.iosUrl && (
              <a
                href={mobileApp.iosUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[140px] flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gray-900 hover:bg-black text-white text-sm font-semibold transition-colors shadow-sm"
              >
                <Download className="w-4 h-4" />
                iOS 다운로드
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
