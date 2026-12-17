import { Router, Response } from 'express';
import { execFile, spawn } from 'child_process';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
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
const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Docker → PROJECT_DIR env, 로컬 → backend/src/routes의 3단계 위
function getProjectDir(): string {
  return process.env.PROJECT_DIR || path.join(__dirname, '..', '..', '..');
}

// ── 영구 저장 업데이트 상태 (백엔드 재시작 후에도 로그/완료 상태 유지) ──
interface UpdateState {
  running: boolean;
  done: boolean;
  success: boolean;
  upToDate: boolean;
  step: 'idle' | 'git_pull' | 'docker_build' | 'restarting' | 'complete' | 'up_to_date' | 'error';
  logs: string[];
  startedAt?: string;
  finishedAt?: string;
  targetCommit?: string;
}

function getUpdateStateFile(): string {
  const dataDir = process.env.PROJECT_DIR ? '/app/data' : path.join(__dirname, '..', '..', 'data');
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
  } catch { /* ignore */ }
  return path.join(dataDir, 'update-status.json');
}

function persistUpdateState(state: UpdateState) {
  try {
    fs.writeFileSync(getUpdateStateFile(), JSON.stringify(state), 'utf-8');
  } catch { /* ignore */ }
}

function loadInitialUpdateState(): UpdateState {
  const fallback: UpdateState = {
    running: false,
    done: false,
    success: false,
    upToDate: false,
    step: 'idle',
    logs: [],
  };
  try {
    const file = getUpdateStateFile();
    if (!fs.existsSync(file)) return fallback;
    const saved = JSON.parse(fs.readFileSync(file, 'utf-8')) as UpdateState;
    // If the container just came back up after 'restarting', mark update COMPLETE!
    if (saved && saved.step === 'restarting') {
      const now = new Date().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
      saved.logs = [
        ...(Array.isArray(saved.logs) ? saved.logs : []),
        `[${now}] 🎉 새 버전으로 서버 재시작 및 설치가 완료되었습니다!`,
      ].slice(-500);
      saved.running = false;
      saved.done = true;
      saved.success = true;
      saved.step = 'complete';
      saved.finishedAt = new Date().toISOString();
      persistUpdateState(saved);
      return saved;
    }
    // If container crashed/restarted while still running earlier, don't leave it stuck forever
    if (saved && saved.running) {
      saved.running = false;
      saved.done = true;
      saved.success = false;
      saved.step = 'error';
      saved.finishedAt = new Date().toISOString();
      persistUpdateState(saved);
    }
    return saved || fallback;
  } catch {
    return fallback;
  }
}

let updateState: UpdateState = loadInitialUpdateState();

function nowTag(): string {
  return new Date().toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
}

function appendLog(line: string) {
  const trimmed = line.replace(/\r/g, '').trim();
  if (!trimmed) return;
  const entry = trimmed.startsWith('[') ? trimmed : `[${nowTag()}] ${trimmed}`;
  updateState.logs.push(entry);
  if (updateState.logs.length > 500) {
    updateState.logs = updateState.logs.slice(-500);
  }
  persistUpdateState(updateState);
  console.log('[Update]', trimmed);
}

function runCommandStreaming(
  cmd: string,
  args: string[],
  cwd: string
): Promise<{ code: number | null; error?: string }> {
  return new Promise((resolve) => {
    const proc = spawn(cmd, args, { cwd, env: { ...process.env, COMPOSE_ANSI: 'never' } });
    proc.stdout.on('data', (data: Buffer) => {
      data.toString().split('\n').forEach((l: string) => appendLog(l));
    });
    proc.stderr.on('data', (data: Buffer) => {
      data.toString().split('\n').forEach((l: string) => appendLog(l));
    });
    proc.on('close', (code) => resolve({ code }));
    proc.on('error', (err) => resolve({ code: -1, error: err.message }));
  });
}

// GET /api/system/status
router.get('/status', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = getProjectDir();

  execFile('git', ['-c', 'safe.directory=*', 'log', '-1', '--format=%H|%s|%ai'], { cwd: projectDir, timeout: 10000 }, (err, stdout) => {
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
router.post('/update', authenticateToken, requireRole(UserRole.SUPER_ADMIN), (req: AuthRequest, res: Response): void => {
  if (updateState.running) {
    res.json({ status: 'already_running' });
    return;
  }

  const forceRebuild = Boolean(req.body?.forceRebuild);
  const projectDir = getProjectDir();

  // 상태 초기화
  updateState = {
    running: true,
    done: false,
    success: false,
    upToDate: false,
    step: 'git_pull',
    logs: [],
    startedAt: new Date().toISOString(),
  };
  persistUpdateState(updateState);
  appendLog(forceRebuild ? '🔄 강제 재빌드 업데이트를 시작합니다...' : '🔄 GitHub에서 최신 코드를 가져오는 중...');

  // 즉시 응답 — 클라이언트는 폴링으로 진행 상황 확인
  res.json({ status: 'started' });

  (async () => {
    try {
      // 1. Fetch & Pull from GitHub (with safe.directory=* so Docker root never fails ownership check)
      const fetchRes = await runCommandStreaming('git', ['-c', 'safe.directory=*', 'fetch', 'origin', 'main'], projectDir);
      if (fetchRes.code !== 0) {
        appendLog(`❌ git fetch 실패: ${fetchRes.error || `종료 코드 ${fetchRes.code}`}`);
        updateState.running = false;
        updateState.done = true;
        updateState.success = false;
        updateState.step = 'error';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }

      const getHead = (): Promise<string> =>
        new Promise((resolve) => {
          execFile('git', ['-c', 'safe.directory=*', 'rev-parse', '--short', 'HEAD'], { cwd: projectDir }, (_e, out) =>
            resolve((out || '').trim())
          );
        });
      const getOriginHead = (): Promise<string> =>
        new Promise((resolve) => {
          execFile('git', ['-c', 'safe.directory=*', 'rev-parse', '--short', 'origin/main'], { cwd: projectDir }, (_e, out) =>
            resolve((out || '').trim())
          );
        });

      const beforeCommit = await getHead();
      const remoteCommit = await getOriginHead();
      updateState.targetCommit = remoteCommit;
      appendLog(`📌 현재 커밋: ${beforeCommit || 'unknown'} → 최신 커밋: ${remoteCommit || 'unknown'}`);

      if (beforeCommit && remoteCommit && beforeCommit === remoteCommit && !forceRebuild) {
        appendLog('✅ 이미 최신 버전입니다. (다시 빌드하려면 "강제 재빌드" 버튼을 사용하세요)');
        updateState.running = false;
        updateState.done = true;
        updateState.success = true;
        updateState.upToDate = true;
        updateState.step = 'up_to_date';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }

      if (beforeCommit !== remoteCommit) {
        // Preserve server-specific nginx.conf across git reset
        const nginxPath = path.join(projectDir, 'nginx.conf');
        const savedNginxConf = fs.existsSync(nginxPath) ? fs.readFileSync(nginxPath, 'utf8') : null;

        const pullRes = await runCommandStreaming('git', ['-c', 'safe.directory=*', 'pull', '--ff-only', 'origin', 'main'], projectDir);
        if (pullRes.code !== 0) {
          appendLog('⚠️ fast-forward 불가 — origin/main 기준으로 동기화합니다...');
          const resetRes = await runCommandStreaming('git', ['-c', 'safe.directory=*', 'reset', '--hard', 'origin/main'], projectDir);
          if (resetRes.code !== 0) {
            appendLog(`❌ 코드 동기화 실패 (종료 코드: ${resetRes.code})`);
            updateState.running = false;
            updateState.done = true;
            updateState.success = false;
            updateState.step = 'error';
            updateState.finishedAt = new Date().toISOString();
            persistUpdateState(updateState);
            return;
          }
        }
        if (savedNginxConf !== null) {
          try { fs.writeFileSync(nginxPath, savedNginxConf, 'utf8'); } catch {}
        }
        appendLog(`✅ GitHub 코드 다운로드 완료 (${beforeCommit} → ${remoteCommit})`);
      } else {
        appendLog('🔁 강제 재빌드 모드: 현재 최신 코드로 Docker 이미지를 다시 빌드합니다.');
      }

      if (!process.env.PROJECT_DIR) {
        appendLog('✅ 로컬 환경: 코드 업데이트 완료. 서버를 수동으로 재시작하세요.');
        updateState.running = false;
        updateState.done = true;
        updateState.success = true;
        updateState.step = 'complete';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }

      // 2. Verify docker compose is available & auto-detect live compose project name + host path
      updateState.step = 'docker_build';
      persistUpdateState(updateState);
      const composeCheck = await runCommandStreaming('docker', ['compose', 'version'], projectDir);
      if (composeCheck.code !== 0) {
        appendLog('❌ 이 컨테이너에 docker compose 플러그인이 설치되어 있지 않습니다.');
        appendLog('💡 서버 터미널에서 1회만 "docker compose up -d --build"를 실행하면 다음부터는 웹 버튼으로 자동 업데이트됩니다.');
        updateState.running = false;
        updateState.done = true;
        updateState.success = false;
        updateState.step = 'error';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }

      // Auto-detect exact compose project name & host mount path from running container (prevents volume/container_name conflict!)
      const liveProject = await new Promise<string>((resolve) => {
        execFile(
          'docker',
          ['inspect', 'sheltercare-backend', '--format', '{{index .Config.Labels "com.docker.compose.project"}}'],
          (err, stdout) => resolve(!err && stdout.trim() ? stdout.trim() : 'shektercare')
        );
      });
      const hostProjectDir = await new Promise<string>((resolve) => {
        execFile(
          'docker',
          ['inspect', 'sheltercare-backend', '--format', '{{range .Mounts}}{{if eq .Destination "/project"}}{{.Source}}{{end}}{{end}}'],
          (err, stdout) => resolve(!err && stdout.trim() ? stdout.trim() : projectDir)
        );
      });
      const backendImage = await new Promise<string>((resolve) => {
        execFile(
          'docker',
          ['inspect', 'sheltercare-backend', '--format', '{{.Config.Image}}'],
          (err, stdout) => resolve(!err && stdout.trim() ? stdout.trim() : `${liveProject}-backend`)
        );
      });
      appendLog(`📦 Compose 프로젝트 감지: ${liveProject} (${hostProjectDir})`);

      // 3. Build backend & frontend images FIRST while backend stays alive to stream 100% of logs
      appendLog('🐳 Docker 이미지 빌드 시작 (약 2~4분 소요)...');
      const buildArgs = forceRebuild
        ? ['compose', '-p', liveProject, 'build', '--no-cache', '--progress=plain', 'backend', 'frontend']
        : ['compose', '-p', liveProject, 'build', '--progress=plain', 'backend', 'frontend'];
      const buildRes = await runCommandStreaming('docker', buildArgs, projectDir);
      if (buildRes.code !== 0) {
        appendLog(`❌ Docker 빌드 실패 (종료 코드: ${buildRes.code})`);
        updateState.running = false;
        updateState.done = true;
        updateState.success = false;
        updateState.step = 'error';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }
      appendLog('✅ Docker 이미지 빌드 완료!');

      // 4. Recreate frontend first (backend stays alive so logs keep streaming)
      appendLog('🚀 프론트엔드 컨테이너를 새 버전으로 교체 중...');
      const feUp = await runCommandStreaming('docker', ['compose', '-p', liveProject, 'up', '-d', '--no-deps', '--force-recreate', 'frontend'], projectDir);
      if (feUp.code !== 0) {
        appendLog(`❌ 프론트엔드 재시작 실패 (종료 코드: ${feUp.code})`);
        updateState.running = false;
        updateState.done = true;
        updateState.success = false;
        updateState.step = 'error';
        updateState.finishedAt = new Date().toISOString();
        persistUpdateState(updateState);
        return;
      }
      appendLog('✅ 프론트엔드 업데이트 완료!');

      // 5. Persist 'restarting' state BEFORE recreating backend via an independent sibling helper container (never self-kills!)
      updateState.step = 'restarting';
      appendLog('🔄 백엔드 서버를 새 버전으로 재시작합니다... (약 10~15초 후 완료 알림이 표시됩니다)');
      persistUpdateState(updateState);

      setTimeout(() => {
        const bg = spawn(
          'docker',
          [
            'run', '--rm', '-d',
            '-v', '/var/run/docker.sock:/var/run/docker.sock',
            '-v', `${hostProjectDir}:/project`,
            '-w', '/project',
            '--entrypoint', 'docker',
            backendImage,
            'compose', '-p', liveProject, 'up', '-d', '--no-deps', '--force-recreate', 'backend',
          ],
          { cwd: projectDir, detached: true, stdio: 'ignore' }
        );
        bg.unref();
      }, 600);
    } catch (err: any) {
      appendLog(`❌ 예기치 않은 오류: ${err?.message || String(err)}`);
      updateState.running = false;
      updateState.done = true;
      updateState.success = false;
      updateState.step = 'error';
      updateState.finishedAt = new Date().toISOString();
      persistUpdateState(updateState);
    }
  })();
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

    const setOrReplace = (key: string, val: unknown) => {
      // Coerce to string, strip newlines to prevent .env injection, and use a replacer fn
      // so special replacement tokens ($&, $', etc.) in passwords never corrupt .env
      const safeVal = String(val ?? '').replace(/[\r\n]/g, '');
      const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`^${escapedKey}=.*`, 'm');
      if (regex.test(content)) {
        content = content.replace(regex, () => `${key}=${safeVal}`);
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
    if (smtp && typeof smtp === 'object') {
      if (smtp.host !== undefined && smtp.host !== '') {
        const hostStr = String(smtp.host).trim();
        if (!/^[a-zA-Z0-9.-]+$/.test(hostStr) || /^(localhost|127\.|169\.254\.|0\.0\.0\.0)/i.test(hostStr)) {
          res.status(400).json({ error: '유효하지 않은 SMTP 호스트입니다.' });
          return;
        }
        setOrReplace('SMTP_HOST', hostStr);
      } else if (smtp.host === '') {
        setOrReplace('SMTP_HOST', '');
      }
      if (smtp.port !== undefined) {
        const portNum = Number(smtp.port);
        if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
          res.status(400).json({ error: 'SMTP 포트는 1~65535 사이여야 합니다.' });
          return;
        }
        setOrReplace('SMTP_PORT', String(portNum));
      }
      if (smtp.user        !== undefined) setOrReplace('SMTP_USER', smtp.user);
      if (smtp.pass                     ) setOrReplace('SMTP_PASS', smtp.pass); // only if non-empty
      if (smtp.from        !== undefined) setOrReplace('SMTP_FROM', smtp.from);
      if (smtp.backupEmail !== undefined) setOrReplace('BACKUP_EMAIL', smtp.backupEmail);
    }

    fs.writeFileSync(envPath, content, 'utf-8');

    // Note: Do NOT overwrite nginx.conf with an HTTP-only template,
    // which would strip TLS/HTTPS (443), HSTS, and 512MB backup upload settings.

    // Respond before restart so client gets the response
    res.json({ success: true, message: '설정이 저장되었습니다. 서버가 재시작됩니다.' });

    // Launch sibling helper container so backend recreation never self-kills
    setTimeout(() => {
      execFile(
        'docker',
        ['inspect', 'sheltercare-backend', '--format', '{{index .Config.Labels "com.docker.compose.project"}}|{{range .Mounts}}{{if eq .Destination "/project"}}{{.Source}}{{end}}{{end}}|{{.Config.Image}}'],
        (err, stdout) => {
          const [proj, hostDir, img] = (!err ? stdout.trim() : '').split('|');
          const liveProject = proj || 'shektercare';
          const hostProjectDir = hostDir || projectDir;
          const backendImage = img || `${liveProject}-backend`;
          spawn(
            'docker',
            [
              'run', '--rm', '-d',
              '-v', '/var/run/docker.sock:/var/run/docker.sock',
              '-v', `${hostProjectDir}:/project`,
              '-w', '/project',
              '--entrypoint', 'docker',
              backendImage,
              'compose', '-p', liveProject, 'up', '-d', 'backend', 'frontend',
            ],
            { cwd: projectDir, detached: true, stdio: 'ignore' }
          ).unref();
        }
      );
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

// ══════════════════════════════════════════════════════════════════
// 모바일 앱 인앱 업데이트 버전 관리
// ══════════════════════════════════════════════════════════════════
const MOBILE_VERSION_SECTION = 'mobile_app_version';

interface MobileVersionConfig {
  version: string;
  releaseNotes: string;
  downloadUrl: string;
  iosUrl: string;
  showDownloadSection: boolean;
  forceUpdate: boolean;
  updatedAt?: string;
}

const DEFAULT_MOBILE_VERSION: MobileVersionConfig = {
  version: '2.3.1',
  releaseNotes: 'CARE 보호소 통합 관리 전용 앱 최신 버전입니다.',
  downloadUrl: 'https://carekorea.cloud/api/system/mobile-apk',
  iosUrl: '',
  showDownloadSection: true,
  forceUpdate: false,
};

function isValidDownloadUrl(url: string): boolean {
  if (!url) return false;
  return url.startsWith('https://') || (url.startsWith('/') && !url.startsWith('//'));
}

async function readMobileVersionConfig(): Promise<MobileVersionConfig> {
  const row = await prisma.websiteContent.findFirst({
    where: { section: MOBILE_VERSION_SECTION },
    orderBy: { updatedAt: 'desc' },
  });
  if (!row?.content) return DEFAULT_MOBILE_VERSION;
  try {
    const parsed = JSON.parse(row.content);
    const rawAndroid = typeof parsed.downloadUrl === 'string' ? parsed.downloadUrl.trim() : '';
    const rawIos = typeof parsed.iosUrl === 'string' ? parsed.iosUrl.trim() : '';
    return {
      version: typeof parsed.version === 'string' && parsed.version.trim() ? parsed.version.trim() : DEFAULT_MOBILE_VERSION.version,
      releaseNotes: typeof parsed.releaseNotes === 'string' ? parsed.releaseNotes : DEFAULT_MOBILE_VERSION.releaseNotes,
      downloadUrl: isValidDownloadUrl(rawAndroid) ? rawAndroid : '',
      iosUrl: isValidDownloadUrl(rawIos) ? rawIos : '',
      showDownloadSection: typeof parsed.showDownloadSection === 'boolean' ? parsed.showDownloadSection : true,
      forceUpdate: Boolean(parsed.forceUpdate),
      updatedAt: row.updatedAt.toISOString(),
    };
  } catch {
    return DEFAULT_MOBILE_VERSION;
  }
}

// GET /api/system/mobile-version (공개 — 로그인 전에도 최신 앱 버전 및 다운로드 링크 확인 가능)
router.get('/mobile-version', async (_req, res: Response): Promise<void> => {
  try {
    const config = await readMobileVersionConfig();
    res.json(config);
  } catch (error) {
    console.error('Get mobile version error:', error);
    res.json(DEFAULT_MOBILE_VERSION);
  }
});

// GET /api/system/mobile-apk (공개 — 호스트에 빌드된 CARE-v2.apk 직접 스트리밍, 프론트엔드 재빌드 불필요)
router.get('/mobile-apk', (_req, res: Response): void => {
  const projectDir = getProjectDir();
  const candidates = [
    path.join(projectDir, 'frontend', 'public', 'CARE-v2.apk'),
    path.join(projectDir, 'mobile', 'CARE-v2.apk'),
  ];
  const apkFile = candidates.find((p) => fs.existsSync(p));
  if (!apkFile) {
    res.status(404).json({ error: 'APK 파일이 서버에 없습니다. install.sh → 5번으로 먼저 빌드해 주세요.' });
    return;
  }
  try {
    const stat = fs.statSync(apkFile);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="CARE-v2.apk"');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(apkFile).pipe(res);
  } catch (error) {
    console.error('Stream mobile APK error:', error);
    res.status(500).json({ error: 'APK 파일 전송 중 오류가 발생했습니다.' });
  }
});

// GET /api/system/mobile-ai-apk (공개 — 독립 CARE AI 앱 APK 직접 스트리밍)
router.get('/mobile-ai-apk', (_req, res: Response): void => {
  const projectDir = getProjectDir();
  const candidates = [
    path.join(projectDir, 'frontend', 'public', 'CARE-AI.apk'),
    path.join(projectDir, 'mobile-ai', 'CARE-AI.apk'),
  ];
  const apkFile = candidates.find((p) => fs.existsSync(p));
  if (!apkFile) {
    res.status(404).json({ error: 'CARE-AI.apk 파일이 서버에 없습니다.' });
    return;
  }
  try {
    const stat = fs.statSync(apkFile);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="CARE-AI.apk"');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'no-cache');
    fs.createReadStream(apkFile).pipe(res);
  } catch (error) {
    console.error('Stream mobile AI APK error:', error);
    res.status(500).json({ error: 'CARE AI APK 전송 중 오류가 발생했습니다.' });
  }
});

// PUT /api/system/mobile-version (SUPER_ADMIN 전용 — 새 APK/iOS 배포 시 버전/URL 갱신)
router.put(
  '/mobile-version',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { version, releaseNotes, downloadUrl, iosUrl, showDownloadSection, forceUpdate } = req.body || {};
      const cleanVersion = typeof version === 'string' ? version.trim() : '';
      if (!/^\d+\.\d+\.\d+$/.test(cleanVersion)) {
        res.status(400).json({ error: '버전 형식이 올바르지 않습니다. (예: 2.2.4)' });
        return;
      }
      const prev = await readMobileVersionConfig();
      const cleanAndroid =
        downloadUrl === undefined ? prev.downloadUrl : typeof downloadUrl === 'string' ? downloadUrl.trim() : '';
      if (cleanAndroid && !isValidDownloadUrl(cleanAndroid)) {
        res.status(400).json({ error: 'Android 다운로드 URL은 https:// 또는 / 로 시작해야 합니다.' });
        return;
      }
      const cleanIos =
        iosUrl === undefined ? prev.iosUrl : typeof iosUrl === 'string' ? iosUrl.trim() : '';
      if (cleanIos && !isValidDownloadUrl(cleanIos)) {
        res.status(400).json({ error: 'iOS 다운로드 URL은 https:// 또는 / 로 시작해야 합니다.' });
        return;
      }
      const payload: MobileVersionConfig = {
        version: cleanVersion,
        releaseNotes: typeof releaseNotes === 'string' ? releaseNotes.trim().slice(0, 1000) : prev.releaseNotes,
        downloadUrl: cleanAndroid,
        iosUrl: cleanIos,
        showDownloadSection: typeof showDownloadSection === 'boolean' ? showDownloadSection : prev.showDownloadSection,
        forceUpdate: typeof forceUpdate === 'boolean' ? forceUpdate : prev.forceUpdate,
      };

      const existing = await prisma.websiteContent.findMany({
        where: { section: MOBILE_VERSION_SECTION },
        orderBy: { updatedAt: 'desc' },
      });

      if (existing.length > 0) {
        const [primary, ...duplicates] = existing;
        await prisma.websiteContent.update({
          where: { id: primary.id },
          data: {
            title: `Mobile App v${cleanVersion}`,
            content: JSON.stringify(payload),
            isVisible: false,
          },
        });
        if (duplicates.length > 0) {
          await prisma.websiteContent.deleteMany({
            where: { id: { in: duplicates.map((d) => d.id) } },
          });
        }
      } else {
        await prisma.websiteContent.create({
          data: {
            id: uuidv4(),
            section: MOBILE_VERSION_SECTION,
            title: `Mobile App v${cleanVersion}`,
            content: JSON.stringify(payload),
            isVisible: false,
            order: 0,
          },
        });
      }

      res.json({ success: true, ...(await readMobileVersionConfig()) });
    } catch (error) {
      console.error('Update mobile version error:', error);
      res.status(500).json({ error: '모바일 앱 버전 설정 저장에 실패했습니다.' });
    }
  }
);

export default router;
