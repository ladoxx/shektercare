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
import backupRouter, { createBackup, BACKUP_DIR_PATH } from './routes/backup.js';
import { sendMail } from './utils/mailer.js';
import permissionsRouter from './routes/permissions.js';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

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
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:3000', 'http://127.0.0.1:3000']
    : []),
]);

app.use(cors({
  origin: (origin, callback) => {
    // origin이 없으면 서버 간 요청 (curl, Postman 등) — 허용
    if (!origin || allowedOrigins.has(origin)) {
      callback(null, true);
    } else {
      callback(null, false);
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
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

// 민감한 작업 (백업/시스템): 15분에 10번
const sensitiveOpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: { error: '너무 많은 요청입니다. 15분 후 다시 시도하세요.' },
  standardHeaders: false,
  legacyHeaders: false,
});

app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// 업로드 파일 정적 서빙
const uploadsPath = path.join(__dirname, '..', 'uploads');
app.use('/uploads', express.static(uploadsPath));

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

// Rate limit 적용
app.use('/api/auth/login', loginLimiter);
app.use('/api/auth/forgot-password', loginLimiter);
app.use('/api/auth/reset-password', loginLimiter);
app.use('/api/auth/change-password', loginLimiter);
app.use('/api/backup', sensitiveOpLimiter);
app.use('/api/system', sensitiveOpLimiter);
app.use('/api/volunteers', volunteerLimiter);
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

app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);

  // JWT 시크릿 경고
  const secret = process.env.JWT_SECRET || '';
  if (!secret || secret.length < 32 || secret.includes('change-me') || secret.includes('secret')) {
    console.warn('⚠️  경고: JWT_SECRET이 취약합니다. .env 파일에서 강력한 시크릿으로 변경하세요!');
  }
});

// 매주 월요일 새벽 3시에 자동 백업
cron.schedule('0 3 * * 1', async () => {
  try {
    const filename = createBackup();
    console.log(`[Backup] 주간 자동 백업 완료: ${filename}`);

    const backupEmail = process.env.BACKUP_EMAIL;
    if (backupEmail) {
      const filePath = path.join(BACKUP_DIR_PATH, filename);
      const DEFAULT_BACKUP_BODY = `<p>주간 자동 백업이 완료되었습니다.</p><p>파일명: <b>{{filename}}</b></p><p>첨부 파일을 안전한 곳에 보관해 주세요.</p>`;
      const tmpl = await prisma.websiteContent.findFirst({ where: { section: 'email_backup_notification' } });
      const tData = tmpl?.content ? (() => { try { return JSON.parse(tmpl.content!); } catch { return {}; } })() : {};
      const subject = ((tData.subject as string) || '[ShelterCare] 주간 자동 백업 — {{filename}}')
        .replace(/\{\{filename\}\}/g, filename);
      const html = ((tData.body as string) || DEFAULT_BACKUP_BODY)
        .replace(/\{\{filename\}\}/g, filename);
      await sendMail({ to: backupEmail, subject, html, attachments: [{ filename, path: filePath }] });
      console.log(`[Backup] 이메일 발송 완료 → ${backupEmail}`);
    }
  } catch (e) {
    console.error('[Backup] 자동 백업 실패:', e);
  }
});

export default app;
