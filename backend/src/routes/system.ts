import { Router, Response } from 'express';
import { execFile, spawn } from 'child_process';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import {
  getAdoptEmailConfig,
  getLastAdoptMailStatus,
  saveAdoptEmailConfig,
  sendAdoptApplicationNotification,
} from '../utils/adoptNotificationMail.js';
import { getTransporter } from '../utils/mailer.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Docker → PROJECT_DIR env, 로컬 → backend/src/routes의 3단계 위
function getProjectDir(): string {
  return process.env.PROJECT_DIR || path.join(__dirname, '..', '..', '..');
}

// ── 인메모리 업데이트 상태 ──────────────────────────────
interface UpdateState {
  running: boolean;
  done: boolean;
  success: boolean;
  upToDate: boolean;
  step: 'idle' | 'git_pull' | 'docker_build' | 'complete' | 'up_to_date' | 'error';
  logs: string[];
}

let updateState: UpdateState = {
  running: false,
  done: false,
  success: false,
  upToDate: false,
  step: 'idle',
  logs: [],
};

function appendLog(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return;
  updateState.logs.push(trimmed);
  // 로그 최대 400줄 유지
  if (updateState.logs.length > 400) {
    updateState.logs = updateState.logs.slice(-400);
  }
  console.log('[Update]', trimmed);
}

// GET /api/system/status
router.get('/status', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = getProjectDir();

  execFile('git', ['log', '-1', '--format=%H|%s|%ai'], { cwd: projectDir, timeout: 10000 }, (err, stdout) => {
    if (err) {
      res.json({ commit: null, message: 'Git 정보를 불러올 수 없습니다.', date: null });
      return;
    }
    const [hash, message, date] = stdout.trim().split('|');
    res.json({ commit: hash?.slice(0, 7), message, date });
  });
});

// GET /api/system/update-status — 클라이언트 폴링용
router.get('/update-status', authenticateToken, requireRole(UserRole.SUPER_ADMIN), (_req: AuthRequest, res: Response): void => {
  res.json(updateState);
});

// POST /api/system/update
router.post('/update', authenticateToken, requireRole(UserRole.SUPER_ADMIN), (_req: AuthRequest, res: Response): void => {
  if (updateState.running) {
    res.json({ status: 'already_running' });
    return;
  }

  const projectDir = getProjectDir();

  // 상태 초기화
  updateState = {
    running: true,
    done: false,
    success: false,
    upToDate: false,
    step: 'git_pull',
    logs: [],
  };
  appendLog('🔄 GitHub에서 최신 코드를 가져오는 중...');

  // 즉시 응답 — 클라이언트는 폴링으로 진행 상황 확인
  res.json({ status: 'started' });

  execFile('git', ['pull', 'origin', 'main'], { cwd: projectDir, timeout: 60000 }, (err, stdout, stderr) => {
    if (err) {
      appendLog(`❌ git pull 실패: ${err.message}`);
      if (stderr) stderr.trim().split('\n').forEach(l => appendLog(l));
      updateState.running = false;
      updateState.done = true;
      updateState.success = false;
      updateState.step = 'error';
      return;
    }

    const pullResult = stdout.trim();
    pullResult.split('\n').forEach(l => appendLog(l));

    if (pullResult.includes('Already up to date')) {
      appendLog('✅ 이미 최신 버전입니다.');
      updateState.running = false;
      updateState.done = true;
      updateState.success = true;
      updateState.upToDate = true;
      updateState.step = 'up_to_date';
      return;
    }

    appendLog('✅ 코드 다운로드 완료');

    if (process.env.PROJECT_DIR) {
      // Docker 환경 — rebuild
      updateState.step = 'docker_build';
      appendLog('🐳 Docker 이미지 빌드 시작 (2~5분 소요될 수 있습니다)...');

      setTimeout(() => {
        const build = spawn('docker', ['compose', 'up', '-d', '--build'], {
          cwd: projectDir,
        });

        build.stdout.on('data', (data: Buffer) => {
          data.toString().split('\n').forEach((l: string) => appendLog(l));
        });

        build.stderr.on('data', (data: Buffer) => {
          data.toString().split('\n').forEach((l: string) => appendLog(l));
        });

        build.on('close', (code: number | null) => {
          if (code === 0) {
            appendLog('');
            appendLog('✅ 빌드 완료! 서버가 재시작됩니다...');
            updateState.success = true;
          } else {
            appendLog(`❌ 빌드 실패 (종료 코드: ${code})`);
            updateState.success = false;
          }
          updateState.running = false;
          updateState.done = true;
          updateState.step = 'complete';
        });

        build.on('error', (err: Error) => {
          appendLog(`❌ 빌드 프로세스 오류: ${err.message}`);
          updateState.running = false;
          updateState.done = true;
          updateState.success = false;
          updateState.step = 'error';
        });
      }, 500);
    } else {
      // 로컬 환경
      appendLog('✅ 로컬 환경: 코드 업데이트 완료. 서버를 수동으로 재시작하세요.');
      updateState.running = false;
      updateState.done = true;
      updateState.success = true;
      updateState.step = 'complete';
    }
  });
});

// GET /api/system/server-config
router.get('/server-config', authenticateToken, requireRole(UserRole.SUPER_ADMIN), (_req: AuthRequest, res: Response): void => {
  const frontendUrl = process.env.FRONTEND_URL || '';
  let domain = '';
  let useHttps = false;
  try {
    const u = new URL(frontendUrl);
    domain = /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname) ? '' : u.hostname;
    useHttps = u.protocol === 'https:';
  } catch { /* ignore */ }

  res.json({
    domain,
    useHttps,
    ipAccessBlocked: !process.env.EXTRA_CORS_ORIGIN,
    currentFrontendUrl: frontendUrl,
    smtp: {
      host: process.env.SMTP_HOST || '',
      port: process.env.SMTP_PORT || '587',
      user: process.env.SMTP_USER || '',
      from: process.env.SMTP_FROM || '',
      backupEmail: process.env.BACKUP_EMAIL || '',
      // SMTP_PASS is never returned — security
    },
  });
});

// POST /api/system/server-config
router.post('/server-config', authenticateToken, requireRole(UserRole.SUPER_ADMIN), (req: AuthRequest, res: Response): void => {
  try {
    const { domain, useHttps, blockIpAccess, smtp } = req.body;

    // Validate domain — must be a proper hostname (no path/protocol/newlines)
    if (domain !== undefined && domain !== '') {
      const hostnameRegex = /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;
      if (!hostnameRegex.test(domain)) {
        res.status(400).json({ error: '유효하지 않은 도메인 형식입니다.' });
        return;
      }
    }

    const projectDir = getProjectDir();
    const envPath = path.join(projectDir, '.env');

    if (!fs.existsSync(envPath)) {
      res.status(404).json({ error: '.env 파일을 찾을 수 없습니다.' });
      return;
    }

    let content = fs.readFileSync(envPath, 'utf-8');

    const setOrReplace = (key: string, val: string) => {
      // Strip newlines to prevent .env injection
      const safeVal = val.replace(/[\r\n]/g, '');
      // Escape key for safe use in RegExp (env keys are [A-Z_0-9] but be safe)
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`^${escapedKey}=.*`, 'm');
      if (regex.test(content)) {
        content = content.replace(regex, `${key}=${safeVal}`);
      } else {
        content = content.trimEnd() + `\n${key}=${safeVal}\n`;
      }
    };

    // ── Domain update ────────────────────────────────────────────
    if (domain) {
      const oldFrontendUrl = (content.match(/^FRONTEND_URL=(.*)$/m)?.[1] || '').trim();
      const protocol = useHttps ? 'https' : 'http';
      const newFrontendUrl = `${protocol}://${domain}`;

      setOrReplace('FRONTEND_URL', newFrontendUrl);
      setOrReplace('API_URL', `${newFrontendUrl}/api`);
      setOrReplace('UPLOADS_URL', `${newFrontendUrl}/uploads`);

      if (!blockIpAccess && oldFrontendUrl && oldFrontendUrl !== newFrontendUrl) {
        setOrReplace('EXTRA_CORS_ORIGIN', oldFrontendUrl);
      } else if (blockIpAccess) {
        content = content.replace(/^EXTRA_CORS_ORIGIN=.*\n?/m, '');
      }
    }

    // ── SMTP update ──────────────────────────────────────────────
    if (smtp) {
      if (smtp.host      !== undefined) setOrReplace('SMTP_HOST', smtp.host);
      if (smtp.port      !== undefined) setOrReplace('SMTP_PORT', smtp.port);
      if (smtp.user      !== undefined) setOrReplace('SMTP_USER', smtp.user);
      if (smtp.pass                   ) setOrReplace('SMTP_PASS', smtp.pass); // only if non-empty
      if (smtp.from      !== undefined) setOrReplace('SMTP_FROM', smtp.from);
      if (smtp.backupEmail !== undefined) setOrReplace('BACKUP_EMAIL', smtp.backupEmail);
    }

    fs.writeFileSync(envPath, content, 'utf-8');

    // ── Nginx config rewrite (IP block) ─────────────────────────
    if (domain !== undefined || blockIpAccess !== undefined) {
      const nginxPath = path.join(projectDir, 'nginx.conf');
      const ipBlockRule = blockIpAccess
        ? `\n    # Block direct IP access (silent close)\n    if ($host ~* "^\\\\d{1,3}\\\\.\\\\d{1,3}\\\\.\\\\d{1,3}\\\\.\\\\d{1,3}(:\\\\d+)?$") {\n      return 444;\n    }\n`
        : '';
      const nginxConf = `events {\n  worker_connections 1024;\n}\n\nhttp {\n  include       /etc/nginx/mime.types;\n  default_type  application/octet-stream;\n\n  upstream frontend {\n    server frontend:3000;\n  }\n\n  upstream backend {\n    server backend:3001;\n  }\n\n  server {\n    listen 80;\n    server_name _;\n${ipBlockRule}\n    location /api/ {\n      proxy_pass         http://backend;\n      proxy_set_header   Host $host;\n      proxy_set_header   X-Real-IP $remote_addr;\n      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;\n      proxy_set_header   X-Forwarded-Proto $scheme;\n      client_max_body_size 10m;\n    }\n\n    location /uploads/ {\n      proxy_pass         http://backend;\n      proxy_set_header   Host $host;\n      proxy_set_header   X-Forwarded-Proto $scheme;\n    }\n\n    location / {\n      proxy_pass         http://frontend;\n      proxy_set_header   Host $host;\n      proxy_set_header   X-Real-IP $remote_addr;\n      proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;\n      proxy_http_version 1.1;\n      proxy_set_header   Upgrade $http_upgrade;\n      proxy_set_header   Connection 'upgrade';\n      proxy_cache_bypass $http_upgrade;\n    }\n  }\n}\n`;
      try { fs.writeFileSync(nginxPath, nginxConf, 'utf-8'); } catch { /* ignore if can't write */ }
    }

    // Respond before restart so client gets the response
    res.json({ success: true, message: '설정이 저장되었습니다. 서버가 재시작됩니다.' });

    // `up -d` (not restart) so docker re-reads .env and applies new env vars
    // Also restart nginx to pick up new nginx.conf
    setTimeout(() => {
      spawn('docker', ['compose', 'up', '-d', 'backend', 'frontend', 'nginx'], {
        cwd: projectDir,
        detached: true,
        stdio: 'ignore',
      }).unref();
    }, 300);
  } catch (error: any) {
    console.error('Server config update error:', error);
    res.status(500).json({ error: '설정 저장에 실패했습니다.' });
  }
});

// GET /api/system/adopt-email-config — 입양·임보 신청 알림 설정 조회 (중복 정리 포함)
router.get('/adopt-email-config', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const config = await getAdoptEmailConfig();
    res.json({ config, lastStatus: getLastAdoptMailStatus() });
  } catch (error) {
    console.error('Get adopt email config error:', error);
    res.status(500).json({ error: '알림 설정을 불러오지 못했습니다.' });
  }
});

// PUT /api/system/adopt-email-config — 입양·임보 신청 알림 설정 저장 (단일 레코드 보장)
router.put('/adopt-email-config', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { enabled, recipientUserIds, extraEmails, notifyTypes, subject, body } = req.body || {};
    const saved = await saveAdoptEmailConfig({
      ...(typeof enabled === 'boolean' ? { enabled } : {}),
      ...(Array.isArray(recipientUserIds) ? { recipientUserIds } : {}),
      ...(extraEmails !== undefined ? { extraEmails } : {}),
      ...(Array.isArray(notifyTypes) ? { notifyTypes } : {}),
      ...(typeof subject === 'string' ? { subject } : {}),
      ...(typeof body === 'string' ? { body } : {}),
    });
    res.json({ success: true, config: saved });
  } catch (error) {
    console.error('Save adopt email config error:', error);
    res.status(500).json({ error: '알림 설정 저장에 실패했습니다.' });
  }
});

// POST /api/system/test-adopt-email — 입양·임보 신청 알림 테스트 메일 발송
router.post('/test-adopt-email', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!getTransporter()) {
      res.status(400).json({ error: 'SMTP 설정이 되어 있지 않습니다. 먼저 SMTP 탭에서 설정을 저장해 주세요.' });
      return;
    }
    const { enabled, recipientUserIds, extraEmails, notifyTypes, subject, body } = req.body || {};
    const hasUserRecipients = Array.isArray(recipientUserIds) && recipientUserIds.length > 0;
    const hasExtraRecipients = Array.isArray(extraEmails)
      ? extraEmails.length > 0
      : typeof extraEmails === 'string' && extraEmails.trim().length > 0;
    if (!hasUserRecipients && !hasExtraRecipients) {
      res.status(400).json({ error: '테스트 메일을 받을 수신자를 1명 이상 선택하거나 이메일을 입력해 주세요.' });
      return;
    }
    // Persist the current settings so real form submissions immediately use the same recipients & template
    const saved = await saveAdoptEmailConfig({
      ...(typeof enabled === 'boolean' ? { enabled } : {}),
      ...(Array.isArray(recipientUserIds) ? { recipientUserIds } : {}),
      ...(extraEmails !== undefined ? { extraEmails } : {}),
      ...(Array.isArray(notifyTypes) ? { notifyTypes } : {}),
      ...(typeof subject === 'string' ? { subject } : {}),
      ...(typeof body === 'string' ? { body } : {}),
    });
    const result = await sendAdoptApplicationNotification({
      type: '입양',
      animalName: '찐빵 (테스트)',
      person: '홍길동 (테스트)',
      phone: '010-0000-0000',
      answers: [
        { label: '1. 성함', value: '홍길동 (테스트)' },
        { label: '2. 연락처', value: '010-0000-0000' },
        { label: '안내', value: '시스템 관리에서 발송한 테스트 알림 메일입니다.' },
      ],
      overrideConfig: {
        enabled: true,
        recipientUserIds: saved.recipientUserIds,
        extraEmails: saved.extraEmails,
        subject: saved.subject,
        body: saved.body,
      },
    });
    if (result.sentCount === 0) {
      const firstErr = result.failedRecipients[0]?.error;
      res.status(400).json({
        error: firstErr
          ? `메일 발송 실패: ${firstErr}`
          : '선택한 사용자 중 유효한 이메일이 없습니다.',
        failedRecipients: result.failedRecipients,
      });
      return;
    }
    res.json({
      success: true,
      sentCount: result.sentCount,
      recipients: result.recipients,
      failedRecipients: result.failedRecipients,
      config: saved,
    });
  } catch (error: any) {
    console.error('Test adopt email error:', error);
    res.status(500).json({ error: error?.message || '테스트 메일 발송에 실패했습니다.' });
  }
});

export default router;
