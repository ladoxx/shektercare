'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { contentApi, backupApi } from '@/lib/api';
import api from '@/lib/api';
import { FileText, Image, Edit, Plus, ExternalLink, RefreshCw, CheckCircle, AlertCircle, GitBranch, Loader2, Database, Download, RotateCcw, Trash2, Plus as PlusIcon } from 'lucide-react';
import toast from 'react-hot-toast';

export default function AdminDashboard() {
  const [contentCount, setContentCount] = useState(0);
  const [galleryCount, setGalleryCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [gitInfo, setGitInfo] = useState<{ commit: string; message: string; date: string } | null>(null);
  const [updateStatus, setUpdateStatus] = useState<'idle' | 'loading' | 'up_to_date' | 'updating' | 'error'>('idle');
  const [updateMsg, setUpdateMsg] = useState('');
  const [backups, setBackups] = useState<{ filename: string; size: number; createdAt: string }[]>([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [uploadingRestore, setUploadingRestore] = useState(false);
  const [uploadDrag, setUploadDrag] = useState(false);

  useEffect(() => {
    contentApi.getAllAuth()
      .then(data => {
        setContentCount(data.content?.length || 0);
        setGalleryCount(data.gallery?.length || 0);
      })
      .catch(console.error)
      .finally(() => setIsLoading(false));

    api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
    loadBackups();
  }, []);

  const loadBackups = async () => {
    setBackupLoading(true);
    try {
      const data = await backupApi.list();
      setBackups(data.backups || []);
    } catch {}
    finally { setBackupLoading(false); }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const data = await backupApi.create();
      toast.success(data.message || '백업 생성 완료');
      loadBackups();
    } catch {
      toast.error('백업 생성에 실패했습니다.');
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRestore = async (filename: string) => {
    if (!confirm(`"${filename}" 으로 데이터를 복원하시겠습니까?\n현재 데이터는 임시 백업됩니다.`)) return;
    try {
      const data = await backupApi.restore(filename);
      toast.success(data.message);
    } catch {
      toast.error('복원에 실패했습니다.');
    }
  };

  const handleDeleteBackup = async (filename: string) => {
    if (!confirm(`"${filename}" 백업을 삭제하시겠습니까?`)) return;
    try {
      await backupApi.delete(filename);
      toast.success('삭제되었습니다.');
      loadBackups();
    } catch {
      toast.error('삭제에 실패했습니다.');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const handleUploadRestore = async (file: File) => {
    if (!file.name.endsWith('.db')) {
      toast.error('.db 파일만 업로드할 수 있습니다.');
      return;
    }
    if (!confirm(`"${file.name}" 파일로 데이터를 복원하시겠습니까?\n현재 데이터는 자동으로 백업됩니다.`)) return;
    setUploadingRestore(true);
    try {
      const data = await backupApi.uploadRestore(file);
      toast.success(data.message);
      loadBackups();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '복원에 실패했습니다.');
    } finally {
      setUploadingRestore(false);
    }
  };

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
      const detail = err.response?.data?.error || err.message || '업데이트 중 오류가 발생했습니다.';
      setUpdateMsg(detail);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900">사이트 관리 패널</h1>
        <p className="text-gray-500 text-sm mt-0.5">웹사이트 콘텐츠를 관리하세요.</p>
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
        <div className="flex items-start justify-between mb-4 gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <h2 className="font-semibold text-gray-900">시스템 업데이트</h2>
          </div>
          {gitInfo && (
            <span className="text-xs text-gray-400 font-mono bg-gray-50 px-2 py-1 rounded-lg shrink-0">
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

      {/* 데이터베이스 백업 */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <h2 className="font-semibold text-gray-900">데이터베이스 백업</h2>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs text-gray-400 bg-gray-50 px-2 py-1 rounded-lg">매주 월요일 03:00 자동</span>
            <button
              onClick={handleCreateBackup}
              disabled={creatingBackup}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-korean-600 hover:bg-korean-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50"
            >
              {creatingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlusIcon className="w-3.5 h-3.5" />}
              지금 백업
            </button>
          </div>
        </div>

        {backupLoading ? (
          <div className="flex items-center justify-center py-8 text-gray-400 text-sm">
            <Loader2 className="w-4 h-4 animate-spin mr-2" /> 불러오는 중...
          </div>
        ) : backups.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-sm">
            <Database className="w-8 h-8 mx-auto mb-2 opacity-30" />
            <p>백업 파일이 없습니다.</p>
            <p className="text-xs mt-1">지금 백업 버튼을 눌러 첫 백업을 만드세요.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {backups.map((b) => (
              <div key={b.filename} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl hover:bg-gray-100 transition-colors">
                <Database className="w-4 h-4 text-gray-400 flex-shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{b.filename}</p>
                  <p className="text-xs text-gray-400">
                    {new Date(b.createdAt).toLocaleString('ko-KR')} · {formatSize(b.size)}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => backupApi.download(b.filename)}
                    className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="다운로드"
                  >
                    <Download className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleRestore(b.filename)}
                    className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                    title="이 백업으로 복원"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => handleDeleteBackup(b.filename)}
                    className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="삭제"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        <p className="text-xs text-gray-400 mt-3">최대 12개 백업 보관 (약 3개월치). 오래된 백업은 자동 삭제됩니다.</p>

        {/* 파일 업로드 복원 */}
        <div className="mt-5 border-t border-gray-100 pt-5">
          <p className="text-sm font-semibold text-gray-700 mb-2">백업 파일로 복원</p>
          <p className="text-xs text-gray-400 mb-3">PC에 저장된 .db 백업 파일을 업로드하면 데이터가 복원됩니다.</p>
          <label
            onDragOver={e => { e.preventDefault(); setUploadDrag(true); }}
            onDragLeave={() => setUploadDrag(false)}
            onDrop={e => {
              e.preventDefault();
              setUploadDrag(false);
              const file = e.dataTransfer.files?.[0];
              if (file) handleUploadRestore(file);
            }}
            className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed rounded-2xl p-8 cursor-pointer transition-colors ${
              uploadDrag
                ? 'border-korean-400 bg-korean-50'
                : 'border-gray-200 hover:border-korean-300 hover:bg-gray-50'
            }`}
          >
            <input
              type="file"
              accept=".db"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (file) handleUploadRestore(file);
                e.target.value = '';
              }}
            />
            {uploadingRestore ? (
              <>
                <Loader2 className="w-8 h-8 text-korean-500 animate-spin" />
                <p className="text-sm text-korean-600 font-medium">복원 중...</p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center">
                  <Database className="w-6 h-6 text-gray-400" />
                </div>
                <p className="text-sm font-medium text-gray-700">클릭하거나 파일을 여기에 드래그</p>
                <p className="text-xs text-gray-400">.db 파일만 가능 · 최대 100MB</p>
              </>
            )}
          </label>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
        <h2 className="font-semibold text-gray-900 mb-4">빠른 메뉴</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
