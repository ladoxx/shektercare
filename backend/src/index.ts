import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import path from 'path';
import { fileURLToPath } from 'url';
import cron from 'node-cron';

import authRouter from './routes/auth.js';
import sheltersRouter from './routes/shelters.js';
import sectionsRouter from './routes/sections.js';
import cagesRouter from './routes/cages.js';
import dogsRouter from './routes/dogs.js';
import usersRouter from './routes/users.js';
import reportsRouter from './routes/reports.js';
import dashboardRouter from './routes/dashboard.js';
import contentRouter from './routes/content.js';
import uploadRouter from './routes/upload.js';
import volunteersRouter from './routes/volunteers.js';
import systemRouter from './routes/system.js';
import fosterRouter from './routes/foster.js';
import backupRouter, { createBackup, sendBackupEmail } from './routes/backup.js';
import permissionsRouter from './routes/permissions.js';
import adoptPortalRouter from './routes/adoptPortal.js';
import sponsorPortalRouter from './routes/sponsorPortal.js';
import { authenticateToken, checkPermission, isShelterScopedRole } from './middleware/auth.js';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

// Nginx 리버스 프록시 신뢰 — X-Forwarded-For 헤더 허용 (rate-limit 정상 작동)
app.set('trust proxy', 1);

// ── 보안 헤더 (helmet) ──────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'same-site' },
  xContentTypeOptions: true,
  xFrameOptions: { action: 'deny' },
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  contentSecurityPolicy: false, // CSP 비활성 (API 서버용)
}));

// ── CORS ─────────────────────────────────────────────────────────
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';
const allowedOrigins = new Set([
  FRONTEND_URL,
  ...(process.env.EXTRA_CORS_ORIGIN ? [process.env.EXTRA_CORS_ORIGIN] : []),
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:3000', 'http://127.0.0.1:3000']
    : []),
]);

app.use(cors({
  origin: (origin, callback) => {
    // Production: require an Origin header (blocks cross-origin browser requests from unknown origins)
    // Non-production / no-origin: allow server-to-server calls (curl, install.sh, etc.)
    if (!origin) {
      callback(null, process.env.NODE_ENV !== 'production');
      return;
    }
    if (allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
}));

// ── Rate Limiting ────────────────────────────────────────────────
// 로그인 전용: 15분에 5번
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: { error: '너무 많은 로그인 시도입니다. 15분 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// 전체 API: 1분에 200번
const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  message: { error: '요청이 너무 많습니다. 잠시 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// 민감한 작업 (백업/시스템): 15분에 150번 (청크 백업 업로드 지원)
const sensitiveOpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  message: { error: '너무 많은 요청입니다. 15분 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// JSON 파싱 오류를 깔끔한 400 JSON으로 응답
app.use((err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError && 'body' in err) {
    res.status(400).json({ error: '잘못된 JSON 형식입니다.' });
    return;
  }
  next(err);
});

// 업로드 파일 정적 서빙
// 민감한 의료 차트(/uploads/medical) 및 임보 서류(/uploads/foster)는 디코딩된 경로 기준으로 인증 필수
const uploadsPath = path.join(__dirname, '..', 'uploads');
const BLOCKED_UPLOAD_EXTS = new Set(['.html', '.htm', '.svg', '.svgz', '.js', '.mjs', '.cjs', '.xhtml', '.xml', '.swf']);
const uploadsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 600,
  message: { error: '파일 요청이 너무 많습니다. 잠시 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

app.use('/uploads', uploadsLimiter, (req, res, next) => {
  let decodedPath: string;
  try {
    decodedPath = decodeURIComponent(req.path);
  } catch {
    res.status(400).json({ error: '잘못된 파일 경로입니다.' });
    return;
  }

  // Normalize path and reject traversal or dangerous active-content extensions
  const normalized = path.posix.normalize(decodedPath.replace(/\\/g, '/'));
  if (normalized.includes('..') || normalized.includes('\0')) {
    res.status(400).json({ error: '잘못된 파일 경로입니다.' });
    return;
  }

  const ext = path.extname(normalized).toLowerCase();
  if (BLOCKED_UPLOAD_EXTS.has(ext)) {
    res.status(403).json({ error: '허용되지 않는 파일 형식입니다.' });
    return;
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (ext === '.pdf') {
    // Allow browser's built-in PDF viewer while still disallowing scripts/plugins
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'self'");
  } else {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  }
  const lower = normalized.toLowerCase();
  const isMedicalPath =
    lower === '/medical' ||
    lower.startsWith('/medical/') ||
    /^\/dogs\/[^/]+\/medical(\/|$)/i.test(lower);
  const isFosterPath =
    lower === '/foster' ||
    lower.startsWith('/foster/') ||
    /^\/dogs\/[^/]+\/foster(\/|$)/i.test(lower);
  const isProtectedDir = isMedicalPath || isFosterPath;

  if (isProtectedDir) {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    res.setHeader('Cache-Control', 'private, no-store');
    if (ext === '.pdf') {
      res.setHeader('Content-Disposition', 'inline');
    }
    const requiredPerm = isMedicalPath ? 'hospital_view' : 'adoption_view';
    const dogScopedMatch = /^\/dogs\/([^/]+)\/(medical|foster)(\/|$)/i.exec(normalized);
    authenticateToken(req as any, res, () => {
      checkPermission(requiredPerm)(req as any, res, async () => {
        try {
          if (dogScopedMatch && isShelterScopedRole((req as any).user?.role)) {
            const dogId = dogScopedMatch[1];
            const userShelterId = (req as any).user?.shelterId;
            if (!userShelterId) {
              res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
              return;
            }
            const dog = await prisma.dog.findUnique({
              where: { id: dogId },
              select: { shelterId: true },
            });
            if (!dog || dog.shelterId !== userShelterId) {
              res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
              return;
            }
          }
          next();
        } catch (err) {
          console.error('Protected upload access check error:', err);
          res.status(500).json({ error: '서버 오류가 발생했습니다.' });
        }
      });
    });
    return;
  }

  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  if (!res.getHeader('Cache-Control')) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  }
  next();
}, express.static(uploadsPath, { dotfiles: 'deny' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 자원봉사 신청: 1시간에 5번 (스팸 방지)
const volunteerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: '너무 많은 신청입니다. 1시간 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// 파일 업로드 전용: 15분에 150번
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 150,
  message: { error: '업로드 요청이 너무 많습니다. 잠시 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// 모바일 APK 다운로드: 15분에 15번
const apkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: 'APK 다운로드 요청이 너무 많습니다. 잠시 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// 프로필 변경: 15분에 15번
const profileLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  message: { error: '프로필 수정 요청이 너무 많습니다. 잠시 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

// Rate limit 적용
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/forgot-password', loginLimiter);
app.use('/api/auth/reset-password', loginLimiter);
app.use('/api/auth/change-password', loginLimiter);
app.put('/api/auth/profile', profileLimiter);
app.use('/api/upload', uploadLimiter);
app.use('/api/sponsor-portal/upload', uploadLimiter);
app.use('/api/dogs/:id/hospital-records/upload', uploadLimiter);
app.use('/api/foster/:id/documents', uploadLimiter);
app.use('/api/system/mobile-apk', apkLimiter);
app.use('/api/backup', sensitiveOpLimiter);
app.use('/api/system', sensitiveOpLimiter);
app.post('/api/volunteers', volunteerLimiter);
app.use('/api', apiLimiter);

app.use('/api/auth', authRouter);
app.use('/api/shelters', sheltersRouter);
app.use('/api/sections', sectionsRouter);
app.use('/api/cages', cagesRouter);
app.use('/api/dogs', dogsRouter);
app.use('/api/users', usersRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/content', contentRouter);
app.use('/api/upload', uploadRouter);
app.use('/api/volunteers', volunteersRouter);
app.use('/api/system', systemRouter);
app.use('/api/foster', fosterRouter);
app.use('/api/backup', backupRouter);
app.use('/api/permissions', permissionsRouter);
app.use('/api/adopt-portal', adoptPortalRouter);
app.use('/api/sponsor-portal', sponsorPortalRouter);

app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// Global JSON error handler (prevents raw stack trace / HTML error leakage)
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err?.name === 'MulterError') {
    res.status(400).json({ error: `파일 업로드 오류: ${err.message}` });
    return;
  }
  if (err?.message && (err.message.includes('지원하지 않는') || err.message.includes('허용'))) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error('[GlobalError]', err);
  res.status(500).json({ error: '서버 오류가 발생했습니다.' });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);

  // JWT 시크릿 경고
  const secret = process.env.JWT_SECRET || '';
  if (!secret || secret.length < 32 || secret.includes('change-me') || secret.includes('secret')) {
    console.warn('⚠️  경고: JWT_SECRET이 취약합니다. .env 파일에서 강력한 시크릿으로 변경하세요!');
  }
});

// 매시간 실행 — DB에서 스케줄 읽어 조건 충족 시 자동 백업
let lastAutoBackupKey = '';
cron.schedule('0 * * * *', async () => {
  try {
    const now = new Date();
    const runKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}`;
    if (lastAutoBackupKey === runKey) return; // 같은 시간대 중복 실행 방지

    // DB에서 스케줄 설정 읽기 (없으면 기본값: 월요일 03시 활성)
    const schedTmpl = await prisma.websiteContent.findFirst({ where: { section: 'backup_schedule' } });
    const sched = schedTmpl?.content ? (() => { try { return JSON.parse(schedTmpl.content!); } catch { return {}; } })() : {};

    const enabled: boolean = sched.enabled !== false;
    if (!enabled) return;

    const dayOfWeek: number = typeof sched.dayOfWeek === 'number' ? sched.dayOfWeek : 1; // 0=일, 1=월 ...
    const hour: number = typeof sched.hour === 'number' ? sched.hour : 3;

    if (now.getDay() !== dayOfWeek || now.getHours() !== hour) return;

    lastAutoBackupKey = runKey;
    const filename = createBackup();
    console.log(`[Backup] 자동 백업 완료: ${filename}`);
    await sendBackupEmail(filename);
  } catch (e) {
    console.error('[Backup] 자동 백업 실패:', e);
  }
});

export default app;
