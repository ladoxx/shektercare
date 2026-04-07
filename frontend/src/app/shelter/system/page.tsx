'use client';

import React, { useEffect, useRef, useState } from 'react';
import { backupApi } from '@/lib/api';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { UserRole } from '@/types';
import {
  RefreshCw, CheckCircle, AlertCircle, GitBranch, Loader2,
  Database, Download, RotateCcw, Trash2, Terminal, ShieldCheck, Plus, Mail, Clock, Globe, Eye, EyeOff,
} from 'lucide-react';
import toast from 'react-hot-toast';

type UpdatePhase = 'idle' | 'starting' | 'running' | 'up_to_date' | 'done' | 'error';

interface UpdateState {
  running: boolean; done: boolean; success: boolean; upToDate: boolean; step: string; logs: string[];
}

export default function SystemPage() {
  const { user, isLoading } = useAuth();
  const router = useRouter();

  const [gitInfo, setGitInfo] = useState<{ commit: string; message: string; date: string } | null>(null);
  const [updatePhase, setUpdatePhase] = useState<UpdatePhase>('idle');
  const [updateLogs, setUpdateLogs] = useState<string[]>([]);
  const [updateStep, setUpdateStep] = useState('idle');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const terminalRef = useRef<HTMLDivElement>(null);

  const [backups, setBackups] = useState<{ filename: string; size: number; createdAt: string }[]>([]);
  const [backupLoading, setBackupLoading] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [uploadingRestore, setUploadingRestore] = useState(false);
  const [uploadDrag, setUploadDrag] = useState(false);

  // Server config state (SUPER_ADMIN)
  const [serverConfigTab, setServerConfigTab] = useState<'domain' | 'smtp'>('domain');
  const [serverDomain, setServerDomain] = useState('');
  const [serverHttps, setServerHttps] = useState(false);
  const [serverBlockIp, setServerBlockIp] = useState(false);
  const [currentFrontendUrl, setCurrentFrontendUrl] = useState('');
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpUser, setSmtpUser] = useState('');
  const [smtpPass, setSmtpPass] = useState('');
  const [smtpShowPass, setSmtpShowPass] = useState(false);
  const [smtpFrom, setSmtpFrom] = useState('');
  const [smtpBackupEmail, setSmtpBackupEmail] = useState('');
  const [serverConfigSaving, setServerConfigSaving] = useState(false);

  // Backup schedule state (SUPER_ADMIN)
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(1); // 0=일 1=월 ... 6=토
  const [scheduleHour, setScheduleHour] = useState(3);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  // Email template state
  type EmailTemplate = { id: string | null; subject: string; body: string };
  const [activeEmailTab, setActiveEmailTab] = useState<'reset' | 'backup'>('reset');
  const [emailSaving, setEmailSaving] = useState(false);
  const [resetTmpl, setResetTmpl] = useState<EmailTemplate>({
    id: null,
    subject: '[ShelterCare] 비밀번호 재설정',
    body: '<p>안녕하세요 <b>{{name}}</b>님,</p><p>비밀번호 재설정을 요청하셨습니다. 아래 링크를 클릭하여 새 비밀번호를 설정해 주세요.</p><p><a href="{{resetLink}}">{{resetLink}}</a></p><p>이 링크는 <b>1시간</b> 동안만 유효합니다.</p><p>본인이 요청하지 않으셨다면 이 이메일을 무시해 주세요.</p>',
  });
  const [backupTmpl, setBackupTmpl] = useState<EmailTemplate>({
    id: null,
    subject: '[ShelterCare] 주간 자동 백업 — {{filename}}',
    body: '<p>주간 자동 백업이 완료되었습니다.</p><p>파일명: <b>{{filename}}</b></p><p>첨부 파일을 안전한 곳에 보관해 주세요.</p>',
  });

  useEffect(() => {
    if (!isLoading && user) {
      if (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.SHELTER_ADMIN) {
        router.push('/shelter/dashboard');
      }
    }
  }, [isLoading, user]);

  useEffect(() => {
    api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
    loadBackups();
    if (user?.role === UserRole.SUPER_ADMIN) {
      loadEmailTemplates();
      loadBackupSchedule();
      loadServerConfig();
    }
  }, [user?.role]);

  const loadEmailTemplates = async () => {
    try {
      const res = await api.get('/content/all');
      const all: any[] = res.data.content || [];

      const resetItem = all.find((c: any) => c.section === 'email_password_reset');
      if (resetItem) {
        try {
          const d = JSON.parse(resetItem.content || '{}');
          setResetTmpl({ id: resetItem.id, subject: d.subject || resetTmpl.subject, body: d.body || resetTmpl.body });
        } catch { setResetTmpl(t => ({ ...t, id: resetItem.id })); }
      } else {
        // Create default record in DB
        const created = await api.post('/content', {
          section: 'email_password_reset',
          title: '비밀번호 재설정 이메일',
          content: JSON.stringify({ subject: resetTmpl.subject, body: resetTmpl.body }),
          isVisible: false,
        });
        setResetTmpl(t => ({ ...t, id: created.data.id }));
      }

      const backupItem = all.find((c: any) => c.section === 'email_backup_notification');
      if (backupItem) {
        try {
          const d = JSON.parse(backupItem.content || '{}');
          setBackupTmpl({ id: backupItem.id, subject: d.subject || backupTmpl.subject, body: d.body || backupTmpl.body });
        } catch { setBackupTmpl(t => ({ ...t, id: backupItem.id })); }
      } else {
        const created = await api.post('/content', {
          section: 'email_backup_notification',
          title: '백업 알림 이메일',
          content: JSON.stringify({ subject: backupTmpl.subject, body: backupTmpl.body }),
          isVisible: false,
        });
        setBackupTmpl(t => ({ ...t, id: created.data.id }));
      }
    } catch {}
  };

  const loadServerConfig = async () => {
    try {
      const res = await api.get('/system/server-config');
      const d = res.data;
      setServerDomain(d.domain || '');
      setServerHttps(d.useHttps || false);
      setServerBlockIp(d.ipAccessBlocked || false);
      setCurrentFrontendUrl(d.currentFrontendUrl || '');
      if (d.smtp) {
        setSmtpHost(d.smtp.host || '');
        setSmtpPort(d.smtp.port || '587');
        setSmtpUser(d.smtp.user || '');
        setSmtpFrom(d.smtp.from || '');
        setSmtpBackupEmail(d.smtp.backupEmail || '');
      }
    } catch {}
  };

  const handleSaveServerConfig = async () => {
    setServerConfigSaving(true);
    try {
      const body: any = {};
      if (serverConfigTab === 'domain') {
        if (!serverDomain.trim()) { toast.error('도메인 주소를 입력하세요.'); setServerConfigSaving(false); return; }
        body.domain = serverDomain.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '');
        body.useHttps = serverHttps;
        body.blockIpAccess = serverBlockIp;
      } else {
        body.smtp = {
          host: smtpHost,
          port: smtpPort,
          user: smtpUser,
          ...(smtpPass ? { pass: smtpPass } : {}),
          from: smtpFrom,
          backupEmail: smtpBackupEmail,
        };
      }
      await api.post('/system/server-config', body);
      toast.success('저장되었습니다. 서버가 재시작됩니다 (~10초)');
      setSmtpPass('');
      setTimeout(() => loadServerConfig(), 12000);
    } catch { toast.error('저장에 실패했습니다.'); }
    finally { setServerConfigSaving(false); }
  };

  const loadBackupSchedule = async () => {
    try {
      const res = await api.get('/content/all');
      const all: any[] = res.data.content || [];
      const item = all.find((c: any) => c.section === 'backup_schedule');
      if (item) {
        try {
          const d = JSON.parse(item.content || '{}');
          setScheduleId(item.id);
          if (typeof d.enabled === 'boolean') setScheduleEnabled(d.enabled);
          if (typeof d.dayOfWeek === 'number') setScheduleDayOfWeek(d.dayOfWeek);
          if (typeof d.hour === 'number') setScheduleHour(d.hour);
        } catch { setScheduleId(item.id); }
      } else {
        const created = await api.post('/content', {
          section: 'backup_schedule',
          title: '자동 백업 스케줄',
          content: JSON.stringify({ enabled: true, dayOfWeek: 1, hour: 3 }),
          isVisible: false,
        });
        setScheduleId(created.data.id);
      }
    } catch {}
  };

  const handleSaveSchedule = async () => {
    if (!scheduleId) { toast.error('스케줄 ID를 찾을 수 없습니다.'); return; }
    setScheduleSaving(true);
    try {
      await api.put(`/content/${scheduleId}`, {
        content: JSON.stringify({ enabled: scheduleEnabled, dayOfWeek: scheduleDayOfWeek, hour: scheduleHour }),
      });
      toast.success('자동 백업 스케줄이 저장되었습니다.');
    } catch { toast.error('저장에 실패했습니다.'); }
    finally { setScheduleSaving(false); }
  };

  const handleSaveEmailTemplate = async (type: 'reset' | 'backup') => {
    const tmpl = type === 'reset' ? resetTmpl : backupTmpl;
    if (!tmpl.id) { toast.error('템플릿 ID를 찾을 수 없습니다.'); return; }
    setEmailSaving(true);
    try {
      await api.put(`/content/${tmpl.id}`, {
        content: JSON.stringify({ subject: tmpl.subject, body: tmpl.body }),
      });
      toast.success('저장되었습니다.');
    } catch { toast.error('저장에 실패했습니다.'); }
    finally { setEmailSaving(false); }
  };

  useEffect(() => {
    if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
  }, [updateLogs]);

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const startPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const res = await api.get('/system/update-status');
        const state: UpdateState = res.data;
        setUpdateLogs([...state.logs]);
        setUpdateStep(state.step);
        if (state.done) {
          clearInterval(pollRef.current!);
          pollRef.current = null;
          if (state.upToDate) setUpdatePhase('up_to_date');
          else if (state.success) { setUpdatePhase('done'); setTimeout(() => window.location.reload(), 5000); }
          else setUpdatePhase('error');
          api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
        } else {
          setUpdatePhase('running');
        }
      } catch {}
    }, 2000);
  };

  const handleUpdate = async () => {
    setUpdatePhase('starting');
    setUpdateLogs([]);
    setUpdateStep('');
    try {
      const res = await api.post('/system/update');
      if (res.data.status === 'already_running') setUpdatePhase('running');
      startPolling();
    } catch (err: any) {
      setUpdatePhase('error');
      setUpdateLogs([err?.response?.data?.error || '업데이트 요청 실패']);
    }
  };

  const loadBackups = async () => {
    setBackupLoading(true);
    try {
      const data = await backupApi.list();
      setBackups(data.backups || []);
    } catch {} finally { setBackupLoading(false); }
  };

  const handleCreateBackup = async () => {
    setCreatingBackup(true);
    try {
      const data = await backupApi.create();
      toast.success(data.message || '백업 생성 완료');
      loadBackups();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '백업 생성에 실패했습니다.');
    } finally { setCreatingBackup(false); }
  };

  const handleRestore = async (filename: string) => {
    if (!confirm(`"${filename}" 으로 데이터를 복원하시겠습니까?\n현재 데이터는 임시 백업됩니다.`)) return;
    try {
      const data = await backupApi.restore(filename);
      toast.success(data.message);
    } catch { toast.error('복원에 실패했습니다.'); }
  };

  const handleDeleteBackup = async (filename: string) => {
    if (!confirm(`"${filename}" 백업을 삭제하시겠습니까?`)) return;
    try {
      await backupApi.delete(filename);
      toast.success('삭제되었습니다.');
      loadBackups();
    } catch { toast.error('삭제에 실패했습니다.'); }
  };

  const handleUploadRestore = async (file: File) => {
    if (!file.name.endsWith('.db')) { toast.error('.db 파일만 업로드할 수 있습니다.'); return; }
    if (!confirm(`"${file.name}" 파일로 데이터를 복원하시겠습니까?\n현재 데이터는 자동으로 백업됩니다.`)) return;
    setUploadingRestore(true);
    try {
      const data = await backupApi.uploadRestore(file);
      toast.success(data.message);
      loadBackups();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || '복원에 실패했습니다.');
    } finally { setUploadingRestore(false); }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const isUpdating = updatePhase === 'starting' || updatePhase === 'running';
  const stepLabel: Record<string, string> = {
    git_pull: 'GitHub에서 코드 다운로드 중...',
    docker_build: 'Docker 이미지 빌드 중...',
    complete: '빌드 완료',
    up_to_date: '최신 버전',
    error: '오류 발생',
  };

  if (isLoading) return null;

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl font-bold text-gray-900">시스템 관리</h1>
        <p className="text-gray-500 text-sm mt-0.5">백업, 복원, 시스템 업데이트를 관리합니다.</p>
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

        {(isUpdating || updatePhase === 'done' || updatePhase === 'error') && (
          <div className="mb-4">
            <div className="flex items-center gap-2 mb-2">
              {isUpdating ? (
                <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
              ) : updatePhase === 'done' ? (
                <CheckCircle className="w-4 h-4 text-green-500" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-500" />
              )}
              <span className={`text-sm font-medium ${
                isUpdating ? 'text-blue-700' : updatePhase === 'done' ? 'text-green-700' : 'text-red-700'
              }`}>
                {isUpdating
                  ? (stepLabel[updateStep] || '업데이트 진행 중...')
                  : updatePhase === 'done'
                  ? '업데이트 완료! 5초 후 새로고침됩니다...'
                  : '업데이트 실패'}
              </span>
            </div>

            {isUpdating && (
              <div className="w-full h-1.5 bg-blue-100 rounded-full overflow-hidden mb-3">
                <div className={`h-full bg-blue-500 rounded-full transition-all duration-1000 ${
                  updateStep === 'git_pull' ? 'w-1/4 animate-pulse' :
                  updateStep === 'docker_build' ? 'w-3/4 animate-pulse' : 'w-1/2 animate-pulse'
                }`} />
              </div>
            )}

            {updateLogs.length > 0 && (
              <div ref={terminalRef} className="bg-gray-950 rounded-xl p-4 h-52 overflow-y-auto font-mono text-xs leading-relaxed">
                {updateLogs.map((line, i) => (
                  <div key={i} className={
                    line.startsWith('✅') ? 'text-green-400' :
                    line.startsWith('❌') ? 'text-red-400' :
                    line.startsWith('🔄') || line.startsWith('🐳') ? 'text-blue-400' : 'text-gray-300'
                  }>{line || '\u00A0'}</div>
                ))}
                {isUpdating && <div className="text-gray-500 animate-pulse">▋</div>}
              </div>
            )}
          </div>
        )}

        {updatePhase === 'up_to_date' && (
          <div className="mb-4 p-4 bg-green-50 rounded-xl flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-green-500 shrink-0" />
            <p className="text-sm text-green-700">이미 최신 버전입니다.</p>
          </div>
        )}

        <button
          onClick={handleUpdate}
          disabled={isUpdating}
          className="flex items-center gap-2 px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-medium hover:bg-gray-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {updatePhase === 'starting' ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : isUpdating ? (
            <Terminal className="w-4 h-4" />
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
            <div>
              <h2 className="font-semibold text-gray-900">데이터베이스 백업</h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <ShieldCheck className="w-3 h-3 text-green-500" />
                <p className="text-xs text-gray-400">강아지 · 보호소 · 사용자 · 권한 — 전체 데이터 포함</p>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {user?.role === UserRole.SUPER_ADMIN && (
              <span className={`text-xs px-2 py-1 rounded-lg ${scheduleEnabled ? 'text-green-600 bg-green-50' : 'text-gray-400 bg-gray-50'}`}>
                {scheduleEnabled
                  ? `매주 ${['일','월','화','수','목','금','토'][scheduleDayOfWeek]}요일 ${String(scheduleHour).padStart(2,'0')}:00 자동`
                  : '자동 백업 꺼짐'}
              </span>
            )}
            <button
              onClick={handleCreateBackup}
              disabled={creatingBackup}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-korean-600 hover:bg-korean-700 text-white text-sm font-medium rounded-xl transition-colors disabled:opacity-50"
            >
              {creatingBackup ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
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
                  <button onClick={() => backupApi.download(b.filename)} className="p-1.5 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="다운로드">
                    <Download className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleRestore(b.filename)} className="p-1.5 text-gray-400 hover:text-orange-600 hover:bg-orange-50 rounded-lg transition-colors" title="이 백업으로 복원">
                    <RotateCcw className="w-4 h-4" />
                  </button>
                  <button onClick={() => handleDeleteBackup(b.filename)} className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors" title="삭제">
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
              uploadDrag ? 'border-korean-400 bg-korean-50' : 'border-gray-200 hover:border-korean-300 hover:bg-gray-50'
            }`}
          >
            <input type="file" accept=".db" className="hidden" onChange={e => {
              const file = e.target.files?.[0];
              if (file) handleUploadRestore(file);
              e.target.value = '';
            }} />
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
      {/* 서버 설정 (도메인 + SMTP) — SUPER_ADMIN only */}
      {user?.role === UserRole.SUPER_ADMIN && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Globe className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <div>
              <h2 className="font-semibold text-gray-900">서버 설정</h2>
              <p className="text-xs text-gray-400 mt-0.5">도메인 및 이메일(SMTP) 설정을 관리합니다.</p>
            </div>
          </div>

          {/* 탭 */}
          <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit">
            {(['domain', 'smtp'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setServerConfigTab(tab)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  serverConfigTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'domain' ? '도메인' : 'SMTP'}
              </button>
            ))}
          </div>

          {serverConfigTab === 'domain' ? (
            <div className="space-y-4">
              {currentFrontendUrl && (
                <div className="text-xs text-gray-400 bg-gray-50 px-3 py-2 rounded-xl">
                  현재 주소: <span className="font-mono text-gray-600">{currentFrontendUrl}</span>
                </div>
              )}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">도메인 주소</label>
                <input
                  type="text"
                  value={serverDomain}
                  onChange={e => setServerDomain(e.target.value)}
                  placeholder="example.com"
                  className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                />
                <p className="text-xs text-gray-400 mt-1">포트 없이 입력 (예: shelter.mysite.com)</p>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-medium text-gray-700">HTTPS 사용</span>
                  <p className="text-xs text-gray-400 mt-0.5">SSL 인증서 및 리버스 프록시 설정이 필요합니다</p>
                </div>
                <button
                  onClick={() => setServerHttps(v => !v)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${serverHttps ? 'bg-korean-600' : 'bg-gray-200'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${serverHttps ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-sm font-medium text-gray-700">IP 접근 차단</span>
                  <p className="text-xs text-gray-400 mt-0.5">활성화 시 IP 주소로 직접 접속 불가 — 도메인만 가능</p>
                </div>
                <button
                  onClick={() => setServerBlockIp(v => !v)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${serverBlockIp ? 'bg-red-500' : 'bg-gray-200'}`}
                >
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${serverBlockIp ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">SMTP 서버</label>
                  <input type="text" value={smtpHost} onChange={e => setSmtpHost(e.target.value)}
                    placeholder="smtp.gmail.com"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">포트</label>
                  <input type="text" value={smtpPort} onChange={e => setSmtpPort(e.target.value)}
                    placeholder="587"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">SMTP 사용자</label>
                <input type="text" value={smtpUser} onChange={e => setSmtpUser(e.target.value)}
                  placeholder="user@gmail.com"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">비밀번호 (앱 비밀번호)</label>
                <div className="relative">
                  <input
                    type={smtpShowPass ? 'text' : 'password'}
                    value={smtpPass}
                    onChange={e => setSmtpPass(e.target.value)}
                    placeholder="빈칸 = 변경 안 함"
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 pr-10 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  />
                  <button type="button" onClick={() => setSmtpShowPass(v => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                    {smtpShowPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">발신자 이메일</label>
                <input type="email" value={smtpFrom} onChange={e => setSmtpFrom(e.target.value)}
                  placeholder="noreply@example.com"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">백업 수신 이메일</label>
                <input type="email" value={smtpBackupEmail} onChange={e => setSmtpBackupEmail(e.target.value)}
                  placeholder="admin@example.com"
                  className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
              </div>
            </div>
          )}

          <button
            onClick={handleSaveServerConfig}
            disabled={serverConfigSaving}
            className="mt-5 flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
          >
            {serverConfigSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
            적용
          </button>
          <p className="text-xs text-gray-400 mt-2">저장 후 서버가 약 10초 내 재시작됩니다.</p>
        </div>
      )}

      {/* 자동 백업 스케줄 — SUPER_ADMIN only */}
      {user?.role === UserRole.SUPER_ADMIN && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Clock className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <div>
              <h2 className="font-semibold text-gray-900">자동 백업 스케줄</h2>
              <p className="text-xs text-gray-400 mt-0.5">매주 지정한 요일 · 시간에 자동으로 백업하고 이메일로 전송합니다.</p>
            </div>
          </div>

          <div className="space-y-4">
            {/* 활성화 토글 */}
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">자동 백업 활성화</span>
              <button
                onClick={() => setScheduleEnabled(v => !v)}
                className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                  scheduleEnabled ? 'bg-korean-600' : 'bg-gray-200'
                }`}
              >
                <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                  scheduleEnabled ? 'translate-x-6' : 'translate-x-1'
                }`} />
              </button>
            </div>

            {scheduleEnabled && (
              <div className="grid grid-cols-2 gap-4">
                {/* 요일 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">요일</label>
                  <select
                    value={scheduleDayOfWeek}
                    onChange={e => setScheduleDayOfWeek(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  >
                    {['일요일','월요일','화요일','수요일','목요일','금요일','토요일'].map((d, i) => (
                      <option key={i} value={i}>{d}</option>
                    ))}
                  </select>
                </div>
                {/* 시간 */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">시간</label>
                  <select
                    value={scheduleHour}
                    onChange={e => setScheduleHour(Number(e.target.value))}
                    className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  >
                    {Array.from({ length: 24 }, (_, i) => (
                      <option key={i} value={i}>{String(i).padStart(2,'0')}:00</option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <button
              onClick={handleSaveSchedule}
              disabled={scheduleSaving}
              className="flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
            >
              {scheduleSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Clock className="w-4 h-4" />}
              저장
            </button>
          </div>
        </div>
      )}

      {/* 이메일 템플릿 관리 — SUPER_ADMIN only */}
      {user?.role === UserRole.SUPER_ADMIN && (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
          <div className="flex items-center gap-2 mb-4">
            <Mail className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <div>
              <h2 className="font-semibold text-gray-900">이메일 템플릿 관리</h2>
              <p className="text-xs text-gray-400 mt-0.5">시스템이 발송하는 이메일 제목과 본문을 수정합니다.</p>
            </div>
          </div>

          {/* 탭 */}
          <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit">
            {(['reset', 'backup'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setActiveEmailTab(tab)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  activeEmailTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'reset' ? '비밀번호 재설정' : '백업 알림'}
              </button>
            ))}
          </div>

          {(() => {
            const isReset = activeEmailTab === 'reset';
            const tmpl = isReset ? resetTmpl : backupTmpl;
            const setTmpl = isReset ? setResetTmpl : setBackupTmpl;
            const vars = isReset ? ['{{name}}', '{{resetLink}}'] : ['{{filename}}'];

            return (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    제목 (Subject)
                  </label>
                  <input
                    type="text"
                    value={tmpl.subject}
                    onChange={e => setTmpl(t => ({ ...t, subject: e.target.value }))}
                    className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1.5">
                    본문 (HTML)
                  </label>
                  <textarea
                    value={tmpl.body}
                    onChange={e => setTmpl(t => ({ ...t, body: e.target.value }))}
                    rows={12}
                    className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent resize-y"
                  />
                  <p className="text-xs text-gray-400 mt-1.5">
                    사용 가능한 변수:&nbsp;
                    {vars.map(v => (
                      <code key={v} className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600 mr-1">{v}</code>
                    ))}
                  </p>
                </div>
                <button
                  onClick={() => handleSaveEmailTemplate(activeEmailTab)}
                  disabled={emailSaving}
                  className="flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {emailSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                  저장
                </button>
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
