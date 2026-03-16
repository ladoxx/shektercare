'use client';

import React, { useState, useEffect } from 'react';
import { volunteersApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Heart, CheckCircle, XCircle, Clock, Phone, Mail, Calendar, Building2, MessageSquare, Trash2, ChevronDown } from 'lucide-react';

const STATUS_MAP: Record<string, { label: string; color: string; icon: any }> = {
  PENDING:  { label: '대기 중',  color: 'bg-yellow-100 text-yellow-700', icon: Clock },
  APPROVED: { label: '승인됨',   color: 'bg-green-100 text-green-700',   icon: CheckCircle },
  REJECTED: { label: '거절됨',   color: 'bg-red-100 text-red-700',       icon: XCircle },
};

export default function VolunteersPage() {
  const { user } = useAuth();
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('ALL');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [actionError, setActionError] = useState('');

  const isAdmin = user?.role === 'SUPER_ADMIN' || user?.role === 'SHELTER_ADMIN';

  const load = async () => {
    setLoading(true);
    try {
      const data = await volunteersApi.getAll(filter !== 'ALL' ? { status: filter } : {});
      setApplications(data.applications || []);
    } catch { }
    setLoading(false);
  };

  useEffect(() => { load(); }, [filter]);

  const handleStatus = async (id: string, status: string) => {
    setActionLoading(id + status);
    setActionError('');
    try {
      await volunteersApi.updateStatus(id, status, noteInput[id] || undefined);
      await load();
    } catch (err: any) {
      setActionError(err.response?.data?.error || '처리 중 오류가 발생했습니다.');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('이 신청을 삭제하시겠습니까?')) return;
    setActionError('');
    try {
      await volunteersApi.delete(id);
      await load();
    } catch (err: any) {
      setActionError(err.response?.data?.error || '삭제 중 오류가 발생했습니다.');
    }
  };

  const counts = {
    ALL: applications.length,
    PENDING: applications.filter(a => a.status === 'PENDING').length,
    APPROVED: applications.filter(a => a.status === 'APPROVED').length,
    REJECTED: applications.filter(a => a.status === 'REJECTED').length,
  };

  const filtered = filter === 'ALL' ? applications : applications.filter(a => a.status === filter);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">자원봉사 신청 관리</h1>
          <p className="text-gray-500 text-sm mt-1">접수된 자원봉사 신청을 검토하고 승인/거절하세요</p>
        </div>
        <div className="w-12 h-12 bg-green-100 rounded-2xl flex items-center justify-center">
          <Heart className="w-6 h-6 text-green-600" />
        </div>
      </div>

      {/* 필터 탭 */}
      <div className="flex gap-2 flex-wrap">
        {[
          { key: 'ALL',      label: '전체' },
          { key: 'PENDING',  label: '대기 중' },
          { key: 'APPROVED', label: '승인됨' },
          { key: 'REJECTED', label: '거절됨' },
        ].map(tab => (
          <button
            key={tab.key}
            onClick={() => setFilter(tab.key)}
            className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors flex items-center gap-2 ${filter === tab.key ? 'bg-green-600 text-white' : 'bg-white text-gray-600 border border-gray-200 hover:border-green-400'}`}
          >
            {tab.label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${filter === tab.key ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500'}`}>
              {counts[tab.key as keyof typeof counts]}
            </span>
          </button>
        ))}
      </div>

      {/* 오류 메시지 */}
      {actionError && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm flex items-center justify-between">
          {actionError}
          <button onClick={() => setActionError('')} className="ml-2 text-red-400 hover:text-red-600">✕</button>
        </div>
      )}

      {/* 목록 */}
      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-8 h-8 border-4 border-green-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center text-gray-400">
          <Heart className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p>신청이 없습니다</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(app => {
            const statusInfo = STATUS_MAP[app.status] || STATUS_MAP.PENDING;
            const StatusIcon = statusInfo.icon;
            const isOpen = expanded === app.id;
            return (
              <div key={app.id} className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                {/* 헤더 */}
                <div
                  className="flex items-center gap-4 p-5 cursor-pointer hover:bg-gray-50 transition-colors"
                  onClick={() => setExpanded(isOpen ? null : app.id)}
                >
                  <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center text-green-700 font-bold text-sm flex-shrink-0">
                    {app.name[0]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-gray-800">{app.name}</span>
                      {app.age && <span className="text-gray-400 text-sm">{app.age}세</span>}
                      <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full font-medium ${statusInfo.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {statusInfo.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-sm text-gray-500 flex-wrap">
                      <span className="flex items-center gap-1"><Building2 className="w-3 h-3" />{app.shelter?.name}</span>
                      <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${app.visitType === '단체' ? 'bg-blue-100 text-blue-700' : 'bg-gray-100 text-gray-600'}`}>
                        {app.visitType === '단체' ? `👥 단체 ${app.groupSize ? `(${app.groupSize}명)` : ''}` : '👤 개인'}
                      </span>
                      {app.visitDate && <span className="flex items-center gap-1 text-green-600 font-medium"><Calendar className="w-3 h-3" />{app.visitDate}</span>}
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" />{app.availability}</span>
                    </div>
                  </div>
                  <ChevronDown className={`w-5 h-5 text-gray-400 transition-transform flex-shrink-0 ${isOpen ? 'rotate-180' : ''}`} />
                </div>

                {/* 상세 */}
                {isOpen && (
                  <div className="border-t border-gray-100 p-5 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                      <div className="flex items-center gap-2 text-gray-600">
                        <Mail className="w-4 h-4 text-gray-400" />{app.email}
                      </div>
                      <div className="flex items-center gap-2 text-gray-600">
                        <Phone className="w-4 h-4 text-gray-400" />{app.phone}
                      </div>
                    </div>

                    {app.motivation && (
                      <div className="bg-gray-50 rounded-xl p-4">
                        <p className="text-xs text-gray-400 mb-1 flex items-center gap-1"><MessageSquare className="w-3 h-3" />지원 동기</p>
                        <p className="text-sm text-gray-700">{app.motivation}</p>
                      </div>
                    )}

                    {app.notes && (
                      <div className="bg-blue-50 rounded-xl p-4">
                        <p className="text-xs text-blue-400 mb-1">담당자 메모</p>
                        <p className="text-sm text-blue-700">{app.notes}</p>
                      </div>
                    )}

                    {/* 메모 입력 */}
                    <div>
                      <textarea
                        value={noteInput[app.id] || ''}
                        onChange={e => setNoteInput(prev => ({ ...prev, [app.id]: e.target.value }))}
                        placeholder="담당자 메모 (선택사항)..."
                        rows={2}
                        className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm text-gray-900 bg-white resize-none focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    {/* 액션 버튼 */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {app.status !== 'APPROVED' && (
                        <button
                          disabled={!!actionLoading}
                          onClick={() => handleStatus(app.id, 'APPROVED')}
                          className="flex items-center gap-1.5 px-4 py-2 bg-green-600 hover:bg-green-700 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
                        >
                          {actionLoading === app.id + 'APPROVED'
                            ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            : <CheckCircle className="w-4 h-4" />}
                          승인
                        </button>
                      )}
                      {app.status !== 'REJECTED' && (
                        <button
                          disabled={!!actionLoading}
                          onClick={() => handleStatus(app.id, 'REJECTED')}
                          className="flex items-center gap-1.5 px-4 py-2 bg-red-500 hover:bg-red-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
                        >
                          {actionLoading === app.id + 'REJECTED'
                            ? <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            : <XCircle className="w-4 h-4" />}
                          거절
                        </button>
                      )}
                      {app.status !== 'PENDING' && (
                        <button
                          disabled={!!actionLoading}
                          onClick={() => handleStatus(app.id, 'PENDING')}
                          className="flex items-center gap-1.5 px-4 py-2 bg-yellow-500 hover:bg-yellow-600 disabled:opacity-50 text-white rounded-xl text-sm font-medium transition-colors"
                        >
                          <Clock className="w-4 h-4" />대기로 변경
                        </button>
                      )}
                      {isAdmin && (
                        <button
                          onClick={() => handleDelete(app.id)}
                          className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 hover:bg-red-50 text-gray-500 hover:text-red-600 rounded-xl text-sm font-medium transition-colors ml-auto"
                        >
                          <Trash2 className="w-4 h-4" />삭제
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
