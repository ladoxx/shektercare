'use client';

import React, { useEffect, useRef, useState } from 'react';
import { backupApi } from '@/lib/api';
import api from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { UserRole } from '@/types';
import { getRoleText } from '@/lib/utils';
import {
  RefreshCw, CheckCircle, AlertCircle, GitBranch, Loader2,
  Database, Download, RotateCcw, Trash2, Terminal, ShieldCheck, Plus, Mail, Clock, Globe, Eye, EyeOff, Send, Users, Smartphone,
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
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadDrag, setUploadDrag] = useState(false);

  // Server config state (SUPER_ADMIN)
  const [serverConfigTab, setServerConfigTab] = useState<'domain' | 'smtp' | 'email'>('domain');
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

  // Mobile app download & update config (SUPER_ADMIN)
  const [mobileVersion, setMobileVersion] = useState('2.2.4');
  const [mobileAndroidUrl, setMobileAndroidUrl] = useState('');
  const [mobileIosUrl, setMobileIosUrl] = useState('');
  const [mobileReleaseNotes, setMobileReleaseNotes] = useState('');
  const [mobileShowWeb, setMobileShowWeb] = useState(true);
  const [mobileForceUpdate, setMobileForceUpdate] = useState(false);
  const [mobileSaving, setMobileSaving] = useState(false);

  // Backup schedule state (SUPER_ADMIN)
  const [scheduleId, setScheduleId] = useState<string | null>(null);
  const [scheduleEnabled, setScheduleEnabled] = useState(true);
  const [scheduleDayOfWeek, setScheduleDayOfWeek] = useState(1); // 0=일 1=월 ... 6=토
  const [scheduleHour, setScheduleHour] = useState(3);
  const [scheduleMaxBackups, setScheduleMaxBackups] = useState(12);
  const [pruningBackups, setPruningBackups] = useState(false);
  const [scheduleSaving, setScheduleSaving] = useState(false);

  // Email template state
  type EmailTemplate = { id: string | null; subject: string; body: string };
  type AdoptEmailTemplate = EmailTemplate & {
    enabled: boolean;
    recipientUserIds: string[];
    extraEmailsText: string;
    notifyTypes: string[];
  };
  const [activeEmailTab, setActiveEmailTab] = useState<'reset' | 'backup' | 'adopt'>('reset');
  const [emailSaving, setEmailSaving] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [systemUsers, setSystemUsers] = useState<any[]>([]);
  const [recipientSearch, setRecipientSearch] = useState('');
  const [lastAdoptMailStatus, setLastAdoptMailStatus] = useState<{
    at: string;
    status: 'sent' | 'partial' | 'skipped' | 'error';
    detail: string;
    recipients?: string[];
    failedRecipients?: { email: string; error: string }[];
  } | null>(null);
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
  const [adoptTmpl, setAdoptTmpl] = useState<AdoptEmailTemplate>({
    id: null,
    enabled: true,
    recipientUserIds: [],
    extraEmailsText: '',
    notifyTypes: ['입양', '임시보호', '상담'],
    subject: '[CARE ADOPT] 새 {{type}} 신청 접수 — {{animalName}} ({{person}})',
    body: `<div style="font-family: 'Noto Sans KR', sans-serif; color: #24243a; line-height: 1.6; max-width: 640px;">
  <h2 style="color: #2d3082; margin-bottom: 8px;">새 {{type}} 신청서가 접수되었습니다</h2>
  <p style="margin: 0 0 16px; color: #555;">
    <strong>대상 동물:</strong> {{animalName}}<br/>
    <strong>신청자:</strong> {{person}} ({{phone}})<br/>
    <strong>접수 일시:</strong> {{createdAt}}
  </p>
  <h3 style="color: #2d3082; font-size: 15px; margin: 18px 0 8px;">신청서 답변 내용</h3>
  {{answersHtml}}
  <p style="margin-top: 20px;">
    <a href="{{portalLink}}" style="display: inline-block; padding: 10px 18px; background: #2d3082; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold;">
      입양 포털 관리에서 확인하기 →
    </a>
  </p>
</div>`,
  });

  useEffect(() => {
    if (!isLoading && user) {
      if (user.role !== UserRole.SUPER_ADMIN) {
        router.push('/shelter/dashboard');
      }
    }
  }, [isLoading, user]);

  useEffect(() => {
    if (!user || user.role !== UserRole.SUPER_ADMIN) return;
    loadBackups();
    api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
    loadEmailTemplates();
    loadBackupSchedule();
    loadServerConfig();
    // Restore ongoing or recent update logs on page load
    api.get('/system/update-status').then(r => {
      const st: UpdateState = r.data;
        if (st && Array.isArray(st.logs) && st.logs.length > 0) {
          setUpdateLogs(st.logs);
          setUpdateStep(st.step);
          if (st.running || st.step === 'restarting') {
            setUpdatePhase('running');
            startPolling();
          } else if (st.done) {
            if (st.upToDate) setUpdatePhase('up_to_date');
            else if (st.success) setUpdatePhase('done');
            else setUpdatePhase('error');
          }
        }
      }).catch(() => {});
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

      // Load adopt notification config via dedicated endpoint (auto-deduplicates rows)
      try {
        const adoptCfgRes = await api.get('/system/adopt-email-config');
        const cfg = adoptCfgRes.data?.config;
        if (cfg) {
          setAdoptTmpl(prev => ({
            id: 'adopt-email-config',
            enabled: typeof cfg.enabled === 'boolean' ? cfg.enabled : true,
            recipientUserIds: Array.isArray(cfg.recipientUserIds) ? cfg.recipientUserIds : [],
            extraEmailsText: Array.isArray(cfg.extraEmails) ? cfg.extraEmails.join(', ') : '',
            notifyTypes: Array.isArray(cfg.notifyTypes) ? cfg.notifyTypes : ['입양', '임시보호', '상담'],
            subject: cfg.subject || prev.subject,
            body: cfg.body || prev.body,
          }));
        }
        setLastAdoptMailStatus(adoptCfgRes.data?.lastStatus || null);
      } catch {}

      // Load users for recipient selection
      try {
        const usersRes = await api.get('/users');
        const list = usersRes.data?.users || usersRes.data || [];
        setSystemUsers(Array.isArray(list) ? list.filter((u: any) => u.isActive !== false) : []);
      } catch {}
    } catch {}
  };

  const loadServerConfig = async () => {
    try {
      const mobileRes = await api.get('/system/mobile-version').catch(() => null);
      if (mobileRes?.data) {
        setMobileVersion(mobileRes.data.version || '2.2.4');
        setMobileAndroidUrl(mobileRes.data.downloadUrl || '');
        setMobileIosUrl(mobileRes.data.iosUrl || '');
        setMobileReleaseNotes(mobileRes.data.releaseNotes || '');
        setMobileShowWeb(typeof mobileRes.data.showDownloadSection === 'boolean' ? mobileRes.data.showDownloadSection : true);
        setMobileForceUpdate(Boolean(mobileRes.data.forceUpdate));
      }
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

  const handleSaveMobileAppConfig = async () => {
    setMobileSaving(true);
    try {
      await api.put('/system/mobile-version', {
        version: mobileVersion.trim(),
        downloadUrl: mobileAndroidUrl.trim(),
        iosUrl: mobileIosUrl.trim(),
        releaseNotes: mobileReleaseNotes.trim(),
        showDownloadSection: mobileShowWeb,
        forceUpdate: mobileForceUpdate,
      });
      toast.success('모바일 앱 다운로드 및 업데이트 설정이 저장되었습니다.');
    } catch (e: any) {
      toast.error(e?.response?.data?.error || '저장에 실패했습니다.');
    } finally {
      setMobileSaving(false);
    }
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
          if (typeof d.maxBackups === 'number') setScheduleMaxBackups(d.maxBackups);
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
        content: JSON.stringify({
          enabled: scheduleEnabled,
          dayOfWeek: scheduleDayOfWeek,
          hour: scheduleHour,
          maxBackups: scheduleMaxBackups,
        }),
      });
      await backupApi.prune().catch(() => {});
      await loadBackups();
      toast.success('자동 백업 스케줄과 보관 정책이 저장되었습니다.');
    } catch { toast.error('저장에 실패했습니다.'); }
    finally { setScheduleSaving(false); }
  };

  const handleSaveEmailTemplate = async (type: 'reset' | 'backup' | 'adopt') => {
    setEmailSaving(true);
    try {
      if (type === 'adopt') {
        const res = await api.put('/system/adopt-email-config', {
          enabled: adoptTmpl.enabled,
          recipientUserIds: adoptTmpl.recipientUserIds,
          extraEmails: adoptTmpl.extraEmailsText,
          notifyTypes: adoptTmpl.notifyTypes,
          subject: adoptTmpl.subject,
          body: adoptTmpl.body,
        });
        if (res.data?.config) {
          const cfg = res.data.config;
          setAdoptTmpl(prev => ({
            ...prev,
            id: 'adopt-email-config',
            enabled: cfg.enabled,
            recipientUserIds: cfg.recipientUserIds || [],
            extraEmailsText: Array.isArray(cfg.extraEmails) ? cfg.extraEmails.join(', ') : '',
            notifyTypes: cfg.notifyTypes || prev.notifyTypes,
            subject: cfg.subject || prev.subject,
            body: cfg.body || prev.body,
          }));
        }
        toast.success('입양·임보 알림 설정이 저장되었습니다.');
      } else {
        const tmpl = type === 'reset' ? resetTmpl : backupTmpl;
        if (!tmpl.id) { toast.error('템플릿 ID를 찾을 수 없습니다.'); setEmailSaving(false); return; }
        await api.put(`/content/${tmpl.id}`, {
          content: JSON.stringify({ subject: tmpl.subject, body: tmpl.body }),
        });
        toast.success('저장되었습니다.');
      }
    } catch { toast.error('저장에 실패했습니다.'); }
    finally { setEmailSaving(false); }
  };

  const handleSendTestAdoptEmail = async () => {
    if (adoptTmpl.recipientUserIds.length === 0 && !adoptTmpl.extraEmailsText.trim()) {
      toast.error('먼저 수신자를 1명 이상 선택하거나 이메일을 입력해 주세요.');
      return;
    }
    setSendingTestEmail(true);
    try {
      const res = await api.post('/system/test-adopt-email', {
        enabled: adoptTmpl.enabled,
        recipientUserIds: adoptTmpl.recipientUserIds,
        extraEmails: adoptTmpl.extraEmailsText,
        notifyTypes: adoptTmpl.notifyTypes,
        subject: adoptTmpl.subject,
        body: adoptTmpl.body,
      });
      const failed = Array.isArray(res.data?.failedRecipients) ? res.data.failedRecipients : [];
      const sentList = Array.isArray(res.data?.recipients) ? res.data.recipients : [];
      if (failed.length > 0) {
        toast.error(
          `${sentList.length}명 발송 성공, ${failed.length}명 실패 (${failed.map((f: any) => `${f.email}: ${f.error}`).join(' / ')})`,
          { duration: 7000 }
        );
      } else {
        toast.success(`설정 저장 완료! 테스트 메일을 ${sentList.length || res.data?.sentCount || 1}명에게 개별 발송했습니다.`);
      }
    } catch (e: any) {
      toast.error(e?.response?.data?.error || '테스트 메일 발송에 실패했습니다.');
    } finally {
      setSendingTestEmail(false);
    }
  };

  useEffect(() => {
    if (terminalRef.current) terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
  }, [updateLogs]);

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  const notifyUpdateFinished = (success: boolean, upToDate: boolean) => {
    if (upToDate) {
      toast.success('이미 최신 버전입니다.', { duration: 4000 });
      return;
    }
    if (success) {
      toast.success('🎉 시스템 업데이트 및 설치가 완료되었습니다!', { duration: 8000 });
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        try {
          new Notification('CARE 시스템 업데이트 완료', {
            body: '최신 버전으로 빌드 및 서버 재시작이 완료되었습니다.',
            icon: '/icon-192.png',
          });
        } catch {}
      }
    } else {
      toast.error('업데이트 중 오류가 발생했습니다. 아래 로그를 확인해 주세요.', { duration: 7000 });
    }
  };

  const startPolling = () => {
    if (pollRef.current) clearInterval(pollRef.current);
    let reconnectTicks = 0;
    let inFlight = false;
    let stopped = false;
    pollRef.current = setInterval(async () => {
      if (inFlight || stopped) return;
      inFlight = true;
      try {
        const res = await api.get('/system/update-status');
        if (stopped) return;
        reconnectTicks = 0;
        const state: UpdateState = res.data;
        setUpdateLogs([...(state.logs || [])]);
        setUpdateStep(state.step);
        if (state.done) {
          stopped = true;
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          if (state.upToDate) {
            setUpdatePhase('up_to_date');
            notifyUpdateFinished(true, true);
          } else if (state.success) {
            setUpdatePhase('done');
            notifyUpdateFinished(true, false);
          } else {
            setUpdatePhase('error');
            notifyUpdateFinished(false, false);
          }
          api.get('/system/status').then(r => setGitInfo(r.data)).catch(() => {});
        } else {
          setUpdatePhase('running');
        }
      } catch {
        if (stopped) return;
        // Backend briefly drops connection while restarting into the new container — keep waiting
        reconnectTicks += 1;
        setUpdateStep('restarting');
        if (reconnectTicks > 45) {
          stopped = true;
          if (pollRef.current) clearInterval(pollRef.current);
          pollRef.current = null;
          setUpdatePhase('error');
          setUpdateLogs(prev => [...prev, '❌ 서버 재연결 시간이 초과되었습니다. 페이지를 새로고침해 주세요.']);
        }
      } finally {
        inFlight = false;
      }
    }, 1500);
  };

  const handleUpdate = async (forceRebuild = false) => {
    // Request browser notification permission so we can alert the user when the build completes
    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      try { Notification.requestPermission(); } catch {}
    }
    setUpdatePhase('starting');
    setUpdateLogs(['🔄 업데이트 요청을 서버로 전송하는 중...']);
    setUpdateStep('git_pull');
    try {
      const res = await api.post('/system/update', { forceRebuild });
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
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.zip') && !lower.endsWith('.db')) {
      toast.error('.zip (전체 백업) 또는 .db 파일만 업로드할 수 있습니다.');
      return;
    }
    if (!confirm(`"${file.name}" 파일로 데이터를 복원하시겠습니까?\n${lower.endsWith('.zip') ? 'DB와 사진 파일이 함께 복원되며, ' : ''}현재 데이터는 자동으로 백업됩니다.`)) return;
    setUploadingRestore(true);
    setUploadProgress(0);
    try {
      const data = await backupApi.uploadRestore(file, (pct) => setUploadProgress(pct));
      toast.success(data.message);
      loadBackups();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || err?.message || '복원에 실패했습니다.');
    } finally {
      setUploadingRestore(false);
      setUploadProgress(0);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const isUpdating = updatePhase === 'starting' || updatePhase === 'running';
  const stepLabel: Record<string, string> = {
    git_pull: '1/3 · GitHub에서 최신 코드 가져오는 중...',
    docker_build: '2/3 · Docker 이미지 빌드 및 설치 중 (2~4분 소요)...',
    restarting: '3/3 · 새 버전으로 서버 재시작 중 (잠시만 기다려 주세요)...',
    complete: '업데이트 및 설치 완료!',
    up_to_date: '이미 최신 버전입니다',
    error: '업데이트 오류 발생',
  };

  if (isLoading || !user || (user.role !== UserRole.SUPER_ADMIN && user.role !== UserRole.SHELTER_ADMIN)) {
    return null;
  }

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

        {(isUpdating || updatePhase === 'done' || updatePhase === 'error' || updateLogs.length > 0) && (
          <div className="mb-4">
            <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
              <div className="flex items-center gap-2">
                {isUpdating ? (
                  <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                ) : updatePhase === 'done' ? (
                  <CheckCircle className="w-4 h-4 text-emerald-500" />
                ) : updatePhase === 'up_to_date' ? (
                  <CheckCircle className="w-4 h-4 text-green-500" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-red-500" />
                )}
                <span className={`text-sm font-semibold ${
                  isUpdating ? 'text-blue-700' : (updatePhase === 'done' || updatePhase === 'up_to_date') ? 'text-emerald-700' : 'text-red-700'
                }`}>
                  {isUpdating
                    ? (stepLabel[updateStep] || '업데이트 진행 중...')
                    : updatePhase === 'done'
                    ? '🎉 업데이트 및 설치가 완료되었습니다!'
                    : updatePhase === 'up_to_date'
                    ? '이미 최신 버전입니다.'
                    : '업데이트 실패 (아래 로그 확인)'}
                </span>
              </div>
              {updatePhase === 'done' && (
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors"
                >
                  새 버전 적용 (새로고침)
                </button>
              )}
            </div>

            {isUpdating && (
              <div className="w-full h-2 bg-blue-100 rounded-full overflow-hidden mb-3">
                <div className={`h-full bg-blue-600 rounded-full transition-all duration-1000 ${
                  updateStep === 'git_pull' ? 'w-1/4 animate-pulse' :
                  updateStep === 'docker_build' ? 'w-2/3 animate-pulse' :
                  updateStep === 'restarting' ? 'w-[92%] animate-pulse' : 'w-1/2 animate-pulse'
                }`} />
              </div>
            )}

            {updateLogs.length > 0 && (
              <div className="rounded-xl overflow-hidden border border-gray-800 bg-gray-950">
                <div className="flex items-center justify-between px-3.5 py-2 bg-gray-900 border-b border-gray-800 text-[11px] text-gray-400 font-mono">
                  <span className="flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                    실시간 설치 로그 ({updateLogs.length}줄)
                  </span>
                  <span>{isUpdating ? '● 진행 중' : updatePhase === 'done' ? '● 완료' : updatePhase === 'error' ? '● 오류' : '● 대기'}</span>
                </div>
                <div ref={terminalRef} className="p-3.5 h-72 overflow-y-auto font-mono text-xs leading-relaxed space-y-0.5">
                  {updateLogs.map((line, i) => (
                    <div key={i} className={
                      line.includes('✅') || line.includes('🎉') ? 'text-emerald-400 font-medium' :
                      line.includes('❌') ? 'text-red-400 font-medium' :
                      line.includes('⚠️') || line.includes('💡') ? 'text-amber-300' :
                      line.includes('🔄') || line.includes('🐳') || line.includes('🚀') || line.includes('📌') ? 'text-sky-300' : 'text-gray-300'
                    }>{line || '\u00A0'}</div>
                  ))}
                  {isUpdating && <div className="text-sky-400 animate-pulse pt-1">▋</div>}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            onClick={() => handleUpdate(false)}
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
          <button
            type="button"
            onClick={() => handleUpdate(true)}
            disabled={isUpdating}
            className="flex items-center gap-2 px-4 py-2.5 bg-white text-gray-700 border border-gray-300 rounded-xl text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-4 h-4" />
            강제 재빌드
          </button>
        </div>
        <p className="text-xs text-gray-400 mt-2">
          GitHub 저장소에서 최신 코드를 가져와 자동으로 재빌드하며, 완료 시 화면과 브라우저 알림으로 안내합니다.
        </p>
      </div>

      {/* 데이터베이스 백업 */}
      <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 md:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-gray-600 flex-shrink-0" />
            <div>
              <h2 className="font-semibold text-gray-900">데이터베이스 · 사진 전체 백업</h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <ShieldCheck className="w-3 h-3 text-green-500" />
                <p className="text-xs text-gray-400">강아지 · 보호소 · 사용자 · 권한 · 업로드 사진 — 전체 데이터 포함 (.zip)</p>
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
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-gray-800 truncate">{b.filename}</p>
                    <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded-md whitespace-nowrap flex-shrink-0 ${
                      b.filename.endsWith('.zip')
                        ? 'bg-indigo-50 text-indigo-700'
                        : 'bg-gray-200/80 text-gray-600'
                    }`}>
                      {b.filename.endsWith('.zip') ? '전체 (DB+사진)' : 'DB 전용'}
                    </span>
                  </div>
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
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
          <p>
            보관 중 <b>{backups.length} / {scheduleMaxBackups}개</b> · 총{' '}
            <b>{(backups.reduce((s, b) => s + (b.size || 0), 0) / (1024 * 1024)).toFixed(1)} MB</b>{' '}
            <span className="text-gray-400">(90일 초과 · 초과 개수 자동 삭제)</span>
          </p>
          <button
            type="button"
            disabled={pruningBackups}
            onClick={async () => {
              setPruningBackups(true);
              try {
                const res = await backupApi.prune();
                await loadBackups();
                if (res.deletedCount > 0) {
                  toast.success(
                    `오래된 백업 ${res.deletedCount}개 삭제 (${(res.freedBytes / (1024 * 1024)).toFixed(1)}MB 확보)`
                  );
                } else {
                  toast.success('정리할 오래된 백업이 없습니다.');
                }
              } catch {
                toast.error('백업 정리에 실패했습니다.');
              } finally {
                setPruningBackups(false);
              }
            }}
            className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold transition-colors disabled:opacity-50"
          >
            {pruningBackups ? '정리 중...' : '오래된 백업 지금 정리'}
          </button>
        </div>

        {/* 자동 백업 스케줄 — SUPER_ADMIN only */}
        {user?.role === UserRole.SUPER_ADMIN && (
          <div className="mt-5 border-t border-gray-100 pt-5">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-gray-700">자동 백업 스케줄</p>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-gray-600">자동 백업 활성화</span>
                <button onClick={() => setScheduleEnabled(v => !v)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${scheduleEnabled ? 'bg-korean-600' : 'bg-gray-200'}`}>
                  <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${scheduleEnabled ? 'translate-x-6' : 'translate-x-1'}`} />
                </button>
              </div>
              {scheduleEnabled && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">요일</label>
                    <select value={scheduleDayOfWeek} onChange={e => setScheduleDayOfWeek(Number(e.target.value))}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent">
                      {['일요일','월요일','화요일','수요일','목요일','금요일','토요일'].map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">시간</label>
                    <select value={scheduleHour} onChange={e => setScheduleHour(Number(e.target.value))}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent">
                      {Array.from({ length: 24 }, (_, i) => <option key={i} value={i}>{String(i).padStart(2,'0')}:00</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-500 mb-1">최대 보관 개수</label>
                    <select value={scheduleMaxBackups} onChange={e => setScheduleMaxBackups(Number(e.target.value))}
                      className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent">
                      <option value={4}>최근 4개 (약 1개월)</option>
                      <option value={8}>최근 8개 (약 2개월)</option>
                      <option value={12}>최근 12개 (약 3개월)</option>
                    </select>
                  </div>
                </div>
              )}
              <button onClick={handleSaveSchedule} disabled={scheduleSaving}
                className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50">
                {scheduleSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Clock className="w-3.5 h-3.5" />}
                스케줄 저장
              </button>
            </div>
          </div>
        )}

        {/* 파일 업로드 복원 */}
        <div className="mt-5 border-t border-gray-100 pt-5">
          <p className="text-sm font-semibold text-gray-700 mb-2">백업 파일로 복원</p>
          <p className="text-xs text-gray-400 mb-3">PC에 저장된 .zip (DB+사진 전체 백업) 또는 .db 백업 파일을 업로드하면 데이터가 복원됩니다.</p>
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
            <input type="file" accept=".zip,.db" className="hidden" onChange={e => {
              const file = e.target.files?.[0];
              if (file) handleUploadRestore(file);
              e.target.value = '';
            }} />
            {uploadingRestore ? (
              <>
                <Loader2 className="w-8 h-8 text-korean-500 animate-spin" />
                <p className="text-sm text-korean-600 font-medium">
                  {uploadProgress >= 90 ? '압축 해제 및 복원 중...' : `업로드 중... ${uploadProgress}%`}
                </p>
              </>
            ) : (
              <>
                <div className="w-12 h-12 bg-gray-100 rounded-2xl flex items-center justify-center">
                  <Database className="w-6 h-6 text-gray-400" />
                </div>
                <p className="text-sm font-medium text-gray-700">클릭하거나 파일을 여기에 드래그</p>
                <p className="text-xs text-gray-400">.zip (DB+사진 전체 백업) 또는 .db 파일 · 최대 500MB</p>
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
          <div className="flex gap-1 mb-5 bg-gray-100 rounded-xl p-1 w-fit flex-wrap">
            {(['domain', 'smtp', 'email'] as const).map(tab => (
              <button
                key={tab}
                onClick={() => setServerConfigTab(tab)}
                className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  serverConfigTab === tab ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab === 'domain' ? '도메인' : tab === 'smtp' ? 'SMTP' : '이메일 템플릿'}
              </button>
            ))}
          </div>

          {serverConfigTab === 'email' ? (
            <div className="space-y-4">
              <div className="flex gap-1 bg-gray-100 rounded-xl p-1 w-fit flex-wrap">
                {([
                  { key: 'reset', label: '비밀번호 재설정' },
                  { key: 'backup', label: '백업 알림' },
                  { key: 'adopt', label: '입양·임보 신청 알림' },
                ] as const).map(tab => (
                  <button key={tab.key} onClick={() => setActiveEmailTab(tab.key)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${activeEmailTab === tab.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}>
                    {tab.label}
                  </button>
                ))}
              </div>
              {activeEmailTab === 'adopt' ? (
                <div className="space-y-5">
                  {lastAdoptMailStatus && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                        lastAdoptMailStatus.status === 'sent'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                          : lastAdoptMailStatus.status === 'skipped' || lastAdoptMailStatus.status === 'partial'
                          ? 'bg-amber-50 border-amber-200 text-amber-800'
                          : 'bg-red-50 border-red-200 text-red-800'
                      }`}
                    >
                      {lastAdoptMailStatus.status === 'sent' ? (
                        <CheckCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      ) : (
                        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="font-semibold">
                          최근 신청서 알림 발송 결과 ({new Date(lastAdoptMailStatus.at).toLocaleString('ko-KR')})
                        </p>
                        <p className="mt-0.5">{lastAdoptMailStatus.detail}</p>
                        {lastAdoptMailStatus.recipients && lastAdoptMailStatus.recipients.length > 0 && (
                          <p className="mt-0.5 opacity-80">성공: {lastAdoptMailStatus.recipients.join(', ')}</p>
                        )}
                        {lastAdoptMailStatus.failedRecipients && lastAdoptMailStatus.failedRecipients.length > 0 && (
                          <p className="mt-0.5 text-red-700 font-medium">
                            실패: {lastAdoptMailStatus.failedRecipients.map(f => `${f.email} (${f.error})`).join(', ')}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {/* Enable toggle */}
                  <div className="flex items-center justify-between p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <div>
                      <p className="text-sm font-semibold text-gray-800">자동 이메일 알림 사용</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        공개 페이지(/adopt)에서 신청서가 접수되면 선택한 사용자에게 자동으로 메일을 보냅니다.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdoptTmpl(t => ({ ...t, enabled: !t.enabled }))}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors flex-shrink-0 ${adoptTmpl.enabled ? 'bg-korean-600' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${adoptTmpl.enabled ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>

                  {/* Application types */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">알림 발송 대상 신청서</label>
                    <div className="flex flex-wrap gap-2">
                      {(['입양', '임시보호', '상담'] as const).map(typeOpt => {
                        const checked = adoptTmpl.notifyTypes.includes(typeOpt);
                        return (
                          <label
                            key={typeOpt}
                            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium cursor-pointer transition-colors ${
                              checked
                                ? 'bg-korean-50 border-korean-300 text-korean-700'
                                : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={e =>
                                setAdoptTmpl(t => ({
                                  ...t,
                                  notifyTypes: e.target.checked
                                    ? [...t.notifyTypes, typeOpt]
                                    : t.notifyTypes.filter(x => x !== typeOpt),
                                }))
                              }
                              className="w-4 h-4 accent-korean-600"
                            />
                            <span>{typeOpt} 신청</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {/* Recipient User Picker */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-sm font-medium text-gray-700 flex items-center gap-1.5">
                        <Users className="w-4 h-4 text-korean-600" />
                        이메일 수신자 선택 ({adoptTmpl.recipientUserIds.length}명 선택됨)
                      </label>
                      <div className="flex items-center gap-2 text-xs">
                        <button
                          type="button"
                          onClick={() =>
                            setAdoptTmpl(t => ({
                              ...t,
                              recipientUserIds: systemUsers.filter(u => u.email).map(u => u.id),
                            }))
                          }
                          className="text-korean-600 hover:underline font-medium"
                        >
                          전체 선택
                        </button>
                        <span className="text-gray-300">|</span>
                        <button
                          type="button"
                          onClick={() => setAdoptTmpl(t => ({ ...t, recipientUserIds: [] }))}
                          className="text-gray-500 hover:underline"
                        >
                          선택 해제
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      value={recipientSearch}
                      onChange={e => setRecipientSearch(e.target.value)}
                      placeholder="사용자 이름 또는 이메일 검색..."
                      className="w-full border border-gray-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
                    />

                    <div className="border border-gray-200 rounded-xl divide-y divide-gray-100 max-h-56 overflow-y-auto bg-white">
                      {systemUsers
                        .filter(u => {
                          const q = recipientSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            (u.name || '').toLowerCase().includes(q) ||
                            (u.email || '').toLowerCase().includes(q)
                          );
                        })
                        .map(u => {
                          const selected = adoptTmpl.recipientUserIds.includes(u.id);
                          return (
                            <label
                              key={u.id}
                              className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                                selected ? 'bg-korean-50/50' : 'hover:bg-gray-50'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={selected}
                                  disabled={!u.email}
                                  onChange={e =>
                                    setAdoptTmpl(t => ({
                                      ...t,
                                      recipientUserIds: e.target.checked
                                        ? [...t.recipientUserIds, u.id]
                                        : t.recipientUserIds.filter(id => id !== u.id),
                                    }))
                                  }
                                  className="w-4 h-4 accent-korean-600 flex-shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-gray-800 truncate">{u.name}</p>
                                  <p className="text-xs text-gray-500 truncate">{u.email || '이메일 없음'}</p>
                                </div>
                              </div>
                              <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 flex-shrink-0">
                                {getRoleText(u.role)}
                              </span>
                            </label>
                          );
                        })}
                      {systemUsers.length === 0 && (
                        <p className="p-4 text-center text-xs text-gray-400">등록된 사용자가 없습니다.</p>
                      )}
                    </div>

                    {/* Selected recipients preview */}
                    {adoptTmpl.recipientUserIds.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {systemUsers
                          .filter(u => adoptTmpl.recipientUserIds.includes(u.id) && u.email)
                          .map(u => (
                            <span
                              key={u.id}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-korean-50 border border-korean-200 text-korean-700 text-xs font-medium"
                            >
                              {u.name} ({u.email})
                            </span>
                          ))}
                      </div>
                    )}

                    {/* Extra manual email addresses */}
                    <div className="pt-1">
                      <label className="block text-xs font-medium text-gray-600 mb-1">
                        추가 수신 이메일 (선택 · 쉼표로 구분)
                      </label>
                      <input
                        type="text"
                        value={adoptTmpl.extraEmailsText}
                        onChange={e => setAdoptTmpl(t => ({ ...t, extraEmailsText: e.target.value }))}
                        placeholder="예: team@fromcare.org, manager@gmail.com"
                        className="w-full border border-gray-200 rounded-xl px-3.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500"
                      />
                    </div>
                  </div>

                  {/* Subject & HTML Body */}
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">제목 (Subject)</label>
                    <input
                      type="text"
                      value={adoptTmpl.subject}
                      onChange={e => setAdoptTmpl(t => ({ ...t, subject: e.target.value }))}
                      className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1.5">본문 (HTML)</label>
                    <textarea
                      value={adoptTmpl.body}
                      onChange={e => setAdoptTmpl(t => ({ ...t, body: e.target.value }))}
                      rows={10}
                      className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent resize-y"
                    />
                    <p className="text-xs text-gray-400 mt-1.5 leading-relaxed">
                      사용 가능한 변수:&nbsp;
                      {['{{type}}', '{{animalName}}', '{{person}}', '{{phone}}', '{{createdAt}}', '{{answersHtml}}', '{{portalLink}}'].map(v => (
                        <code key={v} className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600 mr-1 inline-block mb-1">{v}</code>
                      ))}
                    </p>
                  </div>
                </div>
              ) : (() => {
                const isReset = activeEmailTab === 'reset';
                const tmpl = isReset ? resetTmpl : backupTmpl;
                const setTmpl = isReset ? setResetTmpl : setBackupTmpl;
                const vars = isReset ? ['{{name}}', '{{resetLink}}'] : ['{{filename}}'];
                return (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">제목 (Subject)</label>
                      <input type="text" value={tmpl.subject} onChange={e => setTmpl(t => ({ ...t, subject: e.target.value }))}
                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent" />
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-1.5">본문 (HTML)</label>
                      <textarea value={tmpl.body} onChange={e => setTmpl(t => ({ ...t, body: e.target.value }))} rows={10}
                        className="w-full border border-gray-300 rounded-xl px-4 py-2.5 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent resize-y" />
                      <p className="text-xs text-gray-400 mt-1.5">사용 가능한 변수:&nbsp;
                        {vars.map(v => <code key={v} className="bg-gray-100 px-1.5 py-0.5 rounded text-gray-600 mr-1">{v}</code>)}
                      </p>
                    </div>
                  </div>
                );
              })()}
            </div>
          ) : serverConfigTab === 'domain' ? (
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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

          <div className="mt-5 flex items-center gap-2.5 flex-wrap">
            <button
              onClick={serverConfigTab === 'email' ? () => handleSaveEmailTemplate(activeEmailTab) : handleSaveServerConfig}
              disabled={serverConfigSaving || emailSaving}
              className="flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
            >
              {(serverConfigSaving || emailSaving) ? <Loader2 className="w-4 h-4 animate-spin" /> : serverConfigTab === 'email' ? <Mail className="w-4 h-4" /> : <Globe className="w-4 h-4" />}
              저장
            </button>
            {serverConfigTab === 'email' && activeEmailTab === 'adopt' && (
              <button
                type="button"
                onClick={handleSendTestAdoptEmail}
                disabled={sendingTestEmail || (adoptTmpl.recipientUserIds.length === 0 && !adoptTmpl.extraEmailsText.trim())}
                className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-gray-50 text-korean-600 border border-korean-200 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
              >
                {sendingTestEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                테스트 메일 발송
              </button>
            )}
          </div>
          {serverConfigTab !== 'email' && (
            <p className="text-xs text-gray-400 mt-2">저장 후 서버가 약 10초 내 재시작됩니다.</p>
          )}
        </div>
      )}

      {/* ── 모바일 앱 다운로드 & 업데이트 링크 관리 (SUPER_ADMIN 전용) ── */}
      {user?.role === UserRole.SUPER_ADMIN && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6 shadow-sm">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center flex-shrink-0">
                <Smartphone className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-base font-bold text-gray-900">모바일 앱 다운로드 · 배포 링크 관리</h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  실제 운영 서버의 APK / iOS 다운로드 주소를 설정하면 웹사이트 다운로드 버튼과 앱 내 업데이트 팝업에 즉시 반영됩니다.
                </p>
              </div>
            </div>
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 flex-shrink-0">
              최고 관리자 전용
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">최신 앱 버전</label>
              <input
                type="text"
                value={mobileVersion}
                onChange={(e) => setMobileVersion(e.target.value)}
                placeholder="2.2.4"
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Android APK 다운로드 URL</label>
              <input
                type="text"
                value={mobileAndroidUrl}
                onChange={(e) => setMobileAndroidUrl(e.target.value)}
                placeholder="https://carekorea.cloud/downloads/CARE-v2.apk 또는 /CARE-v2.apk"
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">iOS 다운로드 URL (선택)</label>
              <input
                type="text"
                value={mobileIosUrl}
                onChange={(e) => setMobileIosUrl(e.target.value)}
                placeholder="https://testflight.apple.com/... (비워두면 Android만 표시)"
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">업데이트 안내 문구</label>
              <input
                type="text"
                value={mobileReleaseNotes}
                onChange={(e) => setMobileReleaseNotes(e.target.value)}
                placeholder="예: UI 개선 및 버그 수정이 포함되었습니다."
                className="w-full border border-gray-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-korean-500 focus:border-transparent"
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mobileShowWeb}
                onChange={(e) => setMobileShowWeb(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-korean-600 focus:ring-korean-500"
              />
              <span className="text-sm font-medium text-gray-700">웹사이트에 앱 다운로드 섹션 표시</span>
            </label>

            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={mobileForceUpdate}
                onChange={(e) => setMobileForceUpdate(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300 text-rose-600 focus:ring-rose-500"
              />
              <span className="text-sm font-medium text-gray-700">모바일 앱 강제 업데이트 팝업</span>
            </label>
          </div>

          <div className="mt-5 flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={handleSaveMobileAppConfig}
              disabled={mobileSaving}
              className="flex items-center gap-2 px-5 py-2.5 bg-korean-600 hover:bg-korean-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
            >
              {mobileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              앱 링크 저장
            </button>
            {mobileAndroidUrl && (
              <a
                href={mobileAndroidUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-korean-600 hover:underline"
              >
                현재 Android 링크 테스트 →
              </a>
            )}
          </div>
        </div>
      )}

    </div>
  );
}
