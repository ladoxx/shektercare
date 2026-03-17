'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { contentApi } from '@/lib/api';
import api from '@/lib/api';
import { FileText, Image, Edit, Plus, ExternalLink, RefreshCw, CheckCircle, AlertCircle, GitBranch, Loader2 } from 'lucide-react';

export default function AdminDashboard() {
  const [contentCount, setContentCount] = useState(0);
  const [galleryCount, setGalleryCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [gitInfo, setGitInfo] = useState<{ commit: string; message: string; date: string } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'loading' | 'up_to_date' | 'updating' | 'error'>('idle');
  const [updateMsg, setUpdateMsg] = useState('');

  useEffect(() => {
    contentApi.getAllAuth()
      .then(data => {
        setContentCount(data.content?.length || 0);
        setGalleryCount(data.gallery?.length || 0);
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));

    // Git bilgisini al
    api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
  }, []);

  const handleUpdate = async () => {
    setUpdateStatus('loading');
    setUpdateMsg('');
    try {
      const res = await api.post('/system/update');
      const { status, message } = res.data;
      setUpdateStatus(status === 'up_to_date' ? 'up_to_date' : 'updating');
      setUpdateMsg(message);

      if (status === 'updating') {
        // 3 dakika sonra sayfayı yenile
        setTimeout(() => window.location.reload(), 180000);
      } else {
        // Güncel ise git bilgisini yenile
        api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
      }
    } catch (err: any) {
      setUpdateStatus('error');
      setUpdateMsg(err.response?.data?.error || '업데이트 중 오류가 발생했습니다.');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">사이트 관리 패널</h1>
        <p className="text-gray-500 text-sm mt-1">웹사이트 콘텐츠를 관리하세요.</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-2 gap-5">
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{contentCount}</p>
              <p className="text-sm text-gray-500">콘텐츠 섹션</p>
            </div>
          </div>
          <Link href="/admin/content" className="text-sm text-blue-600 hover:underline flex items-center gap-1">
            편집하기 <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
              <Image className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{galleryCount}</p>
              <p className="text-sm text-gray-500">갤러리 사진</p>
            </div>
          </div>
          <Link href="/admin/gallery" className="text-sm text-green-600 hover:underline flex items-center gap-1">
            관리하기 <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </div>

      {/* 시스템 업데이트 */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-gray-600" />
            <h2 className="font-semibold text-gray-900">시스템 업데이트</h2>
          </div>
          {gitInfo && (
            <span className="text-xs text-gray-400 font-mono bg-gray-50 px-2 py-1 rounded-lg">
              {gitInfo.commit}
            </span>
          )}
        </div>

        {gitInfo && (
          <div className="mb-4 p-3 bg-gray-50 rounded-xl text-sm text-gray-600">
            <p className="font-medium text-gray-800">{gitInfo.message}</p>
            <p className="text-xs text-gray-400 mt-0.5">
              {gitInfo.date ? new Date(gitInfo.date).toLocaleString('ko-KR') : ''}
            </p>
          </div>
        )}

        {updateStatus === 'updating' && (
          <div className="mb-4 p-4 bg-blue-50 rounded-xl flex items-start gap-3">
            <Loader2 className="w-5 h-5 text-blue-500 animate-spin mt-0.5 shrink-0" />
            <div>
              <p className="text-sm font-semibold text-blue-700">업데이트 진행 중...</p>
              <p className="text-xs text-blue-600 mt-1">{updateMsg}</p>
              <p className="text-xs text-blue-400 mt-1">빌드가 완료되면 페이지가 자동으로 새로고침됩니다.</p>
            </div>
          </div>
        )}

        {updateStatus === 'up_to_date' && (
          <div className="mb-4 p-4 bg-green-50 rounded-xl flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
            <p className="text-sm text-green-700">{updateMsg}</p>
          </div>
        )}

        {updateStatus === 'error' && (
          <div className="mb-4 p-4 bg-red-50 rounded-xl flex items-center gap-3">
            <AlertCircle className="w-5 h-5 text-red-500 shrink-0" />
            <p className="text-sm text-red-700">{updateMsg}</p>
          </div>
        )}

        <button
          onClick={handleUpdate}
          disabled={updateStatus === 'loading' || updateStatus === 'updating'}
          className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {updateStatus === 'loading' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <RefreshCw className="w-4 h-4" />
          )}
          GitHub에서 업데이트
        </button>
        <p className="text-xs text-gray-400 mt-2">
          GitHub 저장소에서 최신 코드를 가져와 자동으로 재빌드합니다.
        </p>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
        <h2 className="font-semibold text-gray-900 mb-4">빠른 메뉴</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link href="/admin/content" className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-primary-300 hover:bg-primary-50 transition-all">
            <Edit className="w-5 h-5 text-primary-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">콘텐츠 편집</p>
              <p className="text-xs text-gray-500">히어로, 소개, 연락처</p>
            </div>
          </Link>
          <Link href="/admin/gallery" className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-green-300 hover:bg-green-50 transition-all">
            <Plus className="w-5 h-5 text-green-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">사진 추가</p>
              <p className="text-xs text-gray-500">갤러리에 새 사진 추가</p>
            </div>
          </Link>
          <Link href="/" target="_blank" className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-gray-300 hover:bg-gray-50 transition-all">
            <ExternalLink className="w-5 h-5 text-gray-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">사이트 보기</p>
              <p className="text-xs text-gray-500">공개 웹사이트</p>
            </div>
          </Link>
          <Link href="/shelter/dashboard" className="flex items-center gap-3 p-4 border border-gray-100 rounded-xl hover:border-korean-300 hover:bg-korean-50 transition-all">
            <FileText className="w-5 h-5 text-korean-600" />
            <div>
              <p className="text-sm font-medium text-gray-900">보호소 관리</p>
              <p className="text-xs text-gray-500">보호소 관리 시스템</p>
            </div>
          </Link>
        </div>
      </div>
    </div>
  );
}
