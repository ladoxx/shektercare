import { Router, Request, Response } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import AdmZip from 'adm-zip';
import { PrismaClient } from '@prisma/client';
import { sendMail } from '../utils/mailer.js';

const prisma = new PrismaClient();

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// DATABASE_URL 환경변수에서 실제 DB 경로를 읽어옴
const _dbUrl = process.env.DATABASE_URL || 'file:./dev.db';
const _dbRelPath = _dbUrl.replace(/^file:/, '');
const DB_PATH = path.isAbsolute(_dbRelPath)
  ? _dbRelPath
  : path.join(process.cwd(), _dbRelPath);

// 백업 디렉토리는 DB 파일과 같은 폴더(Docker 볼륨 내부) 아래에 위치
const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');
export const BACKUP_DIR_PATH = BACKUP_DIR;

// 업로드 파일 디렉토리 (backend/uploads)
const UPLOADS_DIR = path.join(__dirname, '..', '..', 'uploads');
const MAX_BACKUPS = 12; // 기본 최대 12개 보관 (약 3개월)
const MAX_BACKUP_AGE_DAYS = 90; // 90일(3개월) 초과 백업 자동 삭제

async function getConfiguredMaxBackups(): Promise<number> {
  try {
    const row = await prisma.websiteContent.findFirst({ where: { section: 'backup_schedule' } });
    if (row?.content) {
      const parsed = JSON.parse(row.content);
      const n = Number(parsed?.maxBackups);
      if (Number.isInteger(n) && n >= 2 && n <= 24) return n;
    }
  } catch {}
  return MAX_BACKUPS;
}

export function pruneOldBackups(maxKeep = MAX_BACKUPS): {
  deletedCount: number;
  freedBytes: number;
  remainingCount: number;
  totalSize: number;
} {
  let deletedCount = 0;
  let freedBytes = 0;
  const nowMs = Date.now();
  const maxAgeMs = MAX_BACKUP_AGE_DAYS * 24 * 60 * 60 * 1000;

  // 1. Clean up abandoned chunk dirs (>1h old) and leftover .tmp_ files
  try {
    const chunksRoot = path.join(BACKUP_DIR, '.chunks');
    if (fs.existsSync(chunksRoot)) {
      for (const entry of fs.readdirSync(chunksRoot)) {
        const p = path.join(chunksRoot, entry);
        try {
          const st = fs.statSync(p);
          if (nowMs - st.mtimeMs > 60 * 60 * 1000) {
            fs.rmSync(p, { recursive: true, force: true });
          }
        } catch {}
      }
    }
    if (fs.existsSync(BACKUP_DIR)) {
      for (const entry of fs.readdirSync(BACKUP_DIR)) {
        if (!entry.startsWith('.tmp_')) continue;
        const p = path.join(BACKUP_DIR, entry);
        try {
          const st = fs.statSync(p);
          if (nowMs - st.mtimeMs > 60 * 60 * 1000) {
            fs.unlinkSync(p);
          }
        } catch {}
      }
    }
  } catch {}

  // 2. Prune backups exceeding maxKeep OR older than 90 days (always keep at least newest 1)
  const all = getBackupList();
  all.forEach((b, idx) => {
    if (idx === 0) return; // never delete the newest backup
    const ageMs = nowMs - new Date(b.createdAt).getTime();
    if (idx >= maxKeep || ageMs > maxAgeMs) {
      try {
        fs.unlinkSync(path.join(BACKUP_DIR, b.filename));
        deletedCount++;
        freedBytes += b.size;
      } catch {}
    }
  });

  const remaining = getBackupList();
  const totalSize = remaining.reduce((sum, b) => sum + b.size, 0);
  if (deletedCount > 0) {
    console.log(`[Backup] 오래된 백업 ${deletedCount}개 자동 삭제 (${(freedBytes / (1024 * 1024)).toFixed(1)}MB 확보)`);
  }
  return { deletedCount, freedBytes, remainingCount: remaining.length, totalSize };
}

const SQLITE_MAGIC = Buffer.from('53514c69746520666f726d6174203300', 'hex');

console.log('[Backup] DB_PATH:', DB_PATH);
console.log('[Backup] BACKUP_DIR:', BACKUP_DIR);
console.log('[Backup] UPLOADS_DIR:', UPLOADS_DIR);

const DEFAULT_BACKUP_BODY = `<p>백업이 완료되었습니다.</p><p>파일명: <b>{{filename}}</b></p><p>첨부 파일을 안전한 곳에 보관해 주세요.</p>`;

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanupSqliteWal(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    try {
      if (fs.existsSync(`${dbPath}${suffix}`)) fs.unlinkSync(`${dbPath}${suffix}`);
    } catch {}
  }
}

export async function sendBackupEmail(filename: string): Promise<void> {
  const backupEmail = process.env.BACKUP_EMAIL;
  if (!backupEmail) return;
  const filePath = path.join(BACKUP_DIR, filename);
  const fileExists = fs.existsSync(filePath);

  let tempDbZipPath: string | null = null;
  try {
    const tmpl = await prisma.websiteContent.findFirst({ where: { section: 'email_backup_notification' } });
    const tData = tmpl?.content ? (() => { try { return JSON.parse(tmpl.content!); } catch { return {}; } })() : {};
    const subject = ((tData.subject as string) || '[ShelterCare] 백업 완료 — {{filename}}')
      .replace(/\{\{filename\}\}/g, filename)
      .replace(/[\r\n]+/g, ' ');
    let html = ((tData.body as string) || DEFAULT_BACKUP_BODY)
      .replace(/\{\{filename\}\}/g, escapeHtml(filename));

    // Gmail/Naver SMTP limit is ~25MB (~18MB raw before base64 overhead).
    // If full ZIP exceeds 18MB, attach a compact DB-only ZIP (~1-3MB) so the admin ALWAYS receives a backup file!
    const MAX_EMAIL_ATTACHMENT_BYTES = 18 * 1024 * 1024;
    const fileSize = fileExists ? fs.statSync(filePath).size : 0;
    let attachments: { filename: string; path: string }[] | undefined;

    if (fileExists && fileSize <= MAX_EMAIL_ATTACHMENT_BYTES) {
      attachments = [{ filename, path: filePath }];
    } else if (fileExists && fs.existsSync(DB_PATH)) {
      const sizeMb = (fileSize / (1024 * 1024)).toFixed(1);
      const dbOnlyName = filename.replace(/\.zip$/i, '_db_only.zip');
      tempDbZipPath = path.join(BACKUP_DIR, `.tmp_${crypto.randomBytes(4).toString('hex')}_${dbOnlyName}`);
      const dbZip = new AdmZip();
      dbZip.addLocalFile(DB_PATH, '', 'database.db');
      dbZip.writeZip(tempDbZipPath);
      const dbZipSize = fs.statSync(tempDbZipPath).size;
      if (dbZipSize <= MAX_EMAIL_ATTACHMENT_BYTES) {
        attachments = [{ filename: dbOnlyName, path: tempDbZipPath }];
        html += `<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;" /><p style="font-size:13px;color:#4b5563;">※ 전체 백업 파일(DB + 사진/영상 포함 <b>${sizeMb}MB</b>)은 메일 첨부 용량(18MB)을 초과하여 서버에 안전하게 보관되었으며, <b>데이터베이스(.db) 백업 파일(${(dbZipSize / (1024 * 1024)).toFixed(2)}MB)</b>을 대신 첨부해 드립니다.<br/>전체 파일은 관리자 페이지 <b>[시스템 관리 → 백업]</b>에서 언제든 다운로드할 수 있습니다.</p>`;
      } else {
        html += `<hr style="border:none;border-top:1px solid #e5e7eb;margin:16px 0;" /><p style="font-size:13px;color:#4b5563;">※ 백업 파일 크기(<b>${sizeMb}MB</b>)가 메일 첨부 제한을 초과하여 서버에 저장되었습니다. 관리자 페이지 <b>[시스템 관리 → 백업]</b>에서 다운로드해 주세요.</p>`;
      }
    }

    await sendMail({ to: backupEmail, subject, html, attachments });
    console.log(`[Backup] 이메일 발송 완료 → ${backupEmail} (첨부: ${attachments?.[0]?.filename || '없음'})`);
  } catch (e) {
    console.error('[Backup] 이메일 발송 실패:', e);
  } finally {
    if (tempDbZipPath && fs.existsSync(tempDbZipPath)) {
      try { fs.unlinkSync(tempDbZipPath); } catch {}
    }
  }
}

if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });

function isValidSqliteBuffer(buf: Buffer): boolean {
  return buf.length >= 16 && buf.subarray(0, 16).equals(SQLITE_MAGIC);
}

function isValidSqliteFile(filePath: string): boolean {
  try {
    const header = Buffer.alloc(16);
    const fd = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    return bytesRead === 16 && header.equals(SQLITE_MAGIC);
  } catch {
    return false;
  }
}

function addDirToZip(zip: AdmZip, absDir: string, zipPrefix: string) {
  if (!fs.existsSync(absDir)) return;
  const entries = fs.readdirSync(absDir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(absDir, entry.name);
    const zipPath = zipPrefix ? `${zipPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      addDirToZip(zip, fullPath, zipPath);
    } else if (entry.isFile()) {
      zip.addLocalFile(fullPath, zipPrefix);
    }
  }
}

function restoreFromZipFile(zipPath: string): { restoredFiles: number } {
  const zip = new AdmZip(zipPath);
  const entries = zip.getEntries();

  const MAX_ENTRIES = 10_000;
  if (entries.length > MAX_ENTRIES) {
    throw new Error('ZIP 파일 내 항목 수가 허용 한도를 초과했습니다.');
  }

  // 1. Find & validate database.db (or any top-level .db)
  const dbEntry =
    entries.find((e) => !e.isDirectory && e.entryName.replace(/\\/g, '/') === 'database.db') ||
    entries.find((e) => !e.isDirectory && /^[^/\\]+\.db$/i.test(e.entryName));

  if (!dbEntry) {
    throw new Error('ZIP 파일 안에 유효한 데이터베이스(.db) 파일이 없습니다.');
  }

  const dbBuf = dbEntry.getData();
  if (!isValidSqliteBuffer(dbBuf)) {
    throw new Error('ZIP 안의 DB 파일이 유효한 SQLite 데이터베이스가 아닙니다.');
  }

  // 2. Auto-backup current DB before overwriting
  const preRestoreName = `before_restore_${Date.now()}_${crypto.randomBytes(2).toString('hex')}.db`;
  if (fs.existsSync(DB_PATH)) {
    fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, preRestoreName));
  }

  // 3. Remove stale SQLite WAL/SHM files before overwriting DB
  cleanupSqliteWal(DB_PATH);
  fs.writeFileSync(DB_PATH, dbBuf);

  // 4. Safely extract uploads/* entries (strict Zip-Slip, extension allowlist & ZIP-bomb protection)
  const ALLOWED_UPLOAD_EXTS = new Set([
    '.jpg', '.jpeg', '.png', '.gif', '.webp',
    '.pdf', '.doc', '.docx',
    '.mp4', '.webm', '.mov',
  ]);
  const MAX_TOTAL_UNCOMPRESSED = 1024 * 1024 * 1024; // 1GB
  const MAX_SINGLE_FILE = 25 * 1024 * 1024; // 25MB

  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const realUploadsDir = fs.realpathSync(UPLOADS_DIR);
  let restoredFiles = 0;
  let totalBytes = 0;

  for (const entry of entries) {
    if (entry.isDirectory) continue;
    const normalized = entry.entryName.replace(/\\/g, '/').replace(/^\/+/, '');
    if (!normalized.startsWith('uploads/')) continue;

    const relPath = normalized.slice('uploads/'.length);
    if (!relPath || relPath.includes('..') || path.isAbsolute(relPath)) continue;

    const ext = path.extname(relPath).toLowerCase();
    if (!ALLOWED_UPLOAD_EXTS.has(ext)) continue;

    const declaredSize = entry.header?.size || 0;
    if (declaredSize > MAX_SINGLE_FILE || totalBytes + declaredSize > MAX_TOTAL_UNCOMPRESSED) {
      throw new Error('ZIP 압축 해제 크기가 허용 한도를 초과했습니다.');
    }

    const destPath = path.resolve(realUploadsDir, relPath);
    if (!destPath.startsWith(realUploadsDir + path.sep)) continue;

    const fileBuf = entry.getData();
    totalBytes += fileBuf.length;
    if (fileBuf.length > MAX_SINGLE_FILE || totalBytes > MAX_TOTAL_UNCOMPRESSED) {
      throw new Error('ZIP 압축 해제 크기가 허용 한도를 초과했습니다.');
    }

    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    fs.writeFileSync(destPath, fileBuf);
    restoredFiles++;
  }

  return { restoredFiles };
}

// 업로드된 백업 파일(.zip 또는 .db)을 임시 저장
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, BACKUP_DIR),
  filename: (_req, file, cb) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const ext = file.originalname.toLowerCase().endsWith('.zip') ? '.zip' : '.db';
    const rand = crypto.randomBytes(2).toString('hex');
    const name = `uploaded_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${rand}${ext}`;
    cb(null, name);
  },
});

const uploadBackup = multer({
  storage: uploadStorage,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB (DB + 사진 전체 백업 지원)
  fileFilter: (_req, file, cb) => {
    const lower = file.originalname.toLowerCase();
    if (
      lower.endsWith('.zip') ||
      lower.endsWith('.db') ||
      file.mimetype === 'application/zip' ||
      file.mimetype === 'application/x-zip-compressed' ||
      file.mimetype === 'application/octet-stream'
    ) {
      cb(null, true);
    } else {
      cb(new Error('.zip (전체 백업) 또는 .db 파일만 업로드할 수 있습니다.'));
    }
  },
});

function getBackupList() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.zip') || f.endsWith('.db'))
    .map((f) => {
      const filePath = path.join(BACKUP_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        filename: f,
        type: f.endsWith('.zip') ? 'full' : 'db',
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

// 전체 백업 생성 (database.db + uploads/ 전체를 .zip으로 패키징)
export function createBackup(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex');
  const filename = `backup_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${rand}.zip`;
  const dest = path.join(BACKUP_DIR, filename);

  const zip = new AdmZip();
  zip.addLocalFile(DB_PATH, '', 'database.db');
  if (fs.existsSync(UPLOADS_DIR)) {
    addDirToZip(zip, UPLOADS_DIR, 'uploads');
  }
  zip.writeZip(dest);

  // 오래된 백업 자동 삭제 (최대 보관 개수 + 90일 초과 + 임시 청크 정리)
  pruneOldBackups(MAX_BACKUPS);
  getConfiguredMaxBackups()
    .then((limit) => {
      if (limit < MAX_BACKUPS) pruneOldBackups(limit);
    })
    .catch(() => {});

  console.log(`[Backup] 전체 백업 생성 (DB+사진): ${filename}`);
  return filename;
}

// GET /api/backup/list
router.get('/list', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const [backups, maxBackups] = await Promise.all([
      Promise.resolve(getBackupList()),
      getConfiguredMaxBackups(),
    ]);
    const totalSize = backups.reduce((sum, b) => sum + b.size, 0);
    res.json({ backups, totalSize, maxBackups, maxAgeDays: MAX_BACKUP_AGE_DAYS });
  } catch (error) {
    res.status(500).json({ error: '백업 목록을 불러오지 못했습니다.' });
  }
});

// POST /api/backup/prune — 설정된 보관 개수 및 90일 초과 백업 즉시 정리
router.post('/prune', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const maxBackups = await getConfiguredMaxBackups();
    const result = pruneOldBackups(maxBackups);
    res.json({ success: true, maxBackups, maxAgeDays: MAX_BACKUP_AGE_DAYS, ...result });
  } catch (error) {
    console.error('Prune backups error:', error);
    res.status(500).json({ error: '오래된 백업 정리에 실패했습니다.' });
  }
});

// POST /api/backup/create
router.post('/create', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!fs.existsSync(DB_PATH)) {
      console.error('[Backup] DB 파일을 찾을 수 없습니다:', DB_PATH);
      res.status(500).json({ error: 'DB 파일을 찾을 수 없습니다.' });
      return;
    }
    const filename = createBackup();
    sendBackupEmail(filename).catch(() => {});
    res.json({ success: true, filename, message: '전체 백업(DB + 사진)이 생성되었습니다.' });
  } catch (error: any) {
    console.error('Backup error:', error);
    res.status(500).json({ error: '백업 생성에 실패했습니다.' });
  }
});

function resolveSafeBackupPath(rawFilename: string): { filename: string; filePath: string } | null {
  const filename = path.basename(rawFilename || '');
  if (!filename || filename !== rawFilename || !/^[a-zA-Z0-9._-]+\.(zip|db)$/i.test(filename)) {
    return null;
  }
  const filePath = path.join(BACKUP_DIR, filename);
  if (!fs.existsSync(filePath)) return null;
  const realPath = fs.realpathSync(filePath);
  const realBackupDir = fs.realpathSync(BACKUP_DIR);
  if (!realPath.startsWith(realBackupDir + path.sep)) return null;
  return { filename, filePath: realPath };
}

// POST /api/backup/create-from-shell — install.sh에서 호출
const LOOPBACK_IPS = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

router.post('/create-from-shell', async (req: Request, res: Response): Promise<void> => {
  const remoteIp = req.socket?.remoteAddress || '';
  const reqIp = req.ip || '';
  if (!LOOPBACK_IPS.has(remoteIp) || (reqIp && !LOOPBACK_IPS.has(reqIp))) {
    res.status(403).json({ error: '로컬 호스트에서만 호출할 수 있습니다.' });
    return;
  }
  const token = req.headers['x-notify-token'];
  const secret = process.env.BACKUP_NOTIFY_SECRET || process.env.JWT_SECRET;
  if (!secret || typeof token !== 'string' || !token) {
    res.status(403).json({ error: '인증 실패' });
    return;
  }
  const expectedToken = crypto
    .createHmac('sha256', secret)
    .update('backup-notify')
    .digest('hex');
  const tokenBuf = Buffer.from(token);
  const expectedBuf = Buffer.from(expectedToken);
  if (tokenBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(tokenBuf, expectedBuf)) {
    res.status(403).json({ error: '인증 실패' });
    return;
  }
  try {
    if (!fs.existsSync(DB_PATH)) {
      res.status(500).json({ error: 'DB 파일을 찾을 수 없습니다.' });
      return;
    }
    const filename = createBackup();
    sendBackupEmail(filename).catch(() => {});
    res.json({ success: true, filename });
  } catch (error) {
    console.error('Backup create-from-shell error:', error);
    res.status(500).json({ error: '백업 생성에 실패했습니다.' });
  }
});

// GET /api/backup/download/:filename
router.get('/download/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const resolved = resolveSafeBackupPath(req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: '파일을 찾을 수 없거나 허용되지 않는 경로입니다.' });
      return;
    }
    res.download(resolved.filePath, resolved.filename);
  } catch (error) {
    res.status(500).json({ error: '다운로드에 실패했습니다.' });
  }
});

// POST /api/backup/restore/:filename
router.post('/restore/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const resolved = resolveSafeBackupPath(req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: '파일을 찾을 수 없거나 허용되지 않는 경로입니다.' });
      return;
    }
    const { filename, filePath } = resolved;

    if (filename.toLowerCase().endsWith('.zip')) {
      const { restoredFiles } = restoreFromZipFile(filePath);
      getConfiguredMaxBackups().then((n) => pruneOldBackups(n)).catch(() => {});
      res.json({
        success: true,
        message: `${filename} 으로 전체 복원(DB + 사진 ${restoredFiles}개)이 완료되었습니다. 서버를 재시작하면 적용됩니다.`,
      });
      return;
    }

    if (!isValidSqliteFile(filePath)) {
      res.status(400).json({ error: '유효한 SQLite 데이터베이스 파일이 아닙니다.' });
      return;
    }
    const tempName = `before_restore_${Date.now()}_${crypto.randomBytes(2).toString('hex')}.db`;
    fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, tempName));
    cleanupSqliteWal(DB_PATH);
    fs.copyFileSync(filePath, DB_PATH);
    getConfiguredMaxBackups().then((n) => pruneOldBackups(n)).catch(() => {});
    res.json({ success: true, message: `${filename} 으로 복원되었습니다. 서버를 재시작하면 적용됩니다.` });
  } catch (error: any) {
    console.error('Restore error:', error);
    res.status(500).json({ error: '복원에 실패했습니다.' });
  }
});

// POST /api/backup/upload-restore — .zip(전체 백업) 또는 .db 파일 업로드 후 즉시 복원
router.post('/upload-restore',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN),
  uploadBackup.single('backup'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      if (!req.file) {
        res.status(400).json({ error: '파일이 없습니다.' });
        return;
      }
      const uploadedPath = path.join(BACKUP_DIR, req.file.filename);

      if (req.file.filename.toLowerCase().endsWith('.zip')) {
        try {
          const { restoredFiles } = restoreFromZipFile(uploadedPath);
          getConfiguredMaxBackups().then((n) => pruneOldBackups(n)).catch(() => {});
          res.json({
            success: true,
            message: `전체 백업 복원 완료! (DB + 사진/파일 ${restoredFiles}개) 서버를 재시작하면 적용됩니다.`,
          });
          return;
        } catch (zipErr: any) {
          try { fs.unlinkSync(uploadedPath); } catch {}
          res.status(400).json({ error: zipErr?.message || '유효한 백업 ZIP 파일이 아닙니다.' });
          return;
        }
      }

      // .db 단일 복원
      if (!isValidSqliteFile(uploadedPath)) {
        fs.unlinkSync(uploadedPath);
        res.status(400).json({ error: '유효한 SQLite 데이터베이스 파일이 아닙니다.' });
        return;
      }

      const safeName = `before_upload_restore_${Date.now()}_${crypto.randomBytes(2).toString('hex')}.db`;
      fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, safeName));
      cleanupSqliteWal(DB_PATH);
      fs.copyFileSync(uploadedPath, DB_PATH);

      res.json({
        success: true,
        message: 'DB 복원이 완료되었습니다. 서버를 재시작하면 변경사항이 적용됩니다.',
        savedBackup: safeName,
      });
    } catch (error) {
      console.error('Upload restore error:', error);
      res.status(500).json({ error: '복원에 실패했습니다.' });
    }
  }
);

// POST /api/backup/upload-chunk — 대용량(.zip/.db) 백업 분할 업로드 (Nginx 10MB 제한 우회)
const chunkUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

router.post(
  '/upload-chunk',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN),
  chunkUpload.single('chunk'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const uploadId = String(req.body.uploadId || '');
      const chunkIndex = Number(req.body.chunkIndex);
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId) || !Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex > 200) {
        res.status(400).json({ error: '잘못된 청크 파라미터입니다.' });
        return;
      }
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: '청크 데이터가 없습니다.' });
        return;
      }
      const MAX_CHUNK_UPLOAD_BYTES = 500 * 1024 * 1024;
      const chunkDir = path.join(BACKUP_DIR, '.chunks', uploadId);
      fs.mkdirSync(chunkDir, { recursive: true });
      const chunkFile = path.join(chunkDir, String(chunkIndex));
      let currentTotal = 0;
      for (const name of fs.readdirSync(chunkDir)) {
        if (name === String(chunkIndex)) continue;
        try {
          currentTotal += fs.statSync(path.join(chunkDir, name)).size;
        } catch {}
      }
      if (currentTotal + req.file.buffer.length > MAX_CHUNK_UPLOAD_BYTES) {
        res.status(413).json({ error: '업로드 용량이 최대 허용 한도(500MB)를 초과했습니다.' });
        return;
      }
      fs.writeFileSync(chunkFile, req.file.buffer);
      res.json({ ok: true, chunkIndex });
    } catch (error) {
      console.error('Upload chunk error:', error);
      res.status(500).json({ error: '청크 업로드에 실패했습니다.' });
    }
  }
);

// POST /api/backup/upload-complete — 분할 업로드 병합 후 즉시 복원
router.post(
  '/upload-complete',
  authenticateToken,
  requireRole(UserRole.SUPER_ADMIN),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const uploadId = String(req.body.uploadId || '');
    const originalName = String(req.body.filename || 'backup.zip');
    const totalChunks = Number(req.body.totalChunks);
    const chunkDir = path.join(BACKUP_DIR, '.chunks', uploadId);
    let mergedPath: string | null = null;

    try {
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(uploadId) || !Number.isInteger(totalChunks) || totalChunks <= 0 || totalChunks > 200) {
        res.status(400).json({ error: '잘못된 완료 요청입니다.' });
        return;
      }
      if (!fs.existsSync(chunkDir)) {
        res.status(400).json({ error: '업로드된 청크를 찾을 수 없습니다.' });
        return;
      }

      const now = new Date();
      const pad = (n: number) => String(n).padStart(2, '0');
      const ext = originalName.toLowerCase().endsWith('.zip') ? '.zip' : '.db';
      const rand = crypto.randomBytes(2).toString('hex');
      const mergedName = `uploaded_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}_${rand}${ext}`;
      mergedPath = path.join(BACKUP_DIR, mergedName);

      // Merge chunks in order
      const fd = fs.openSync(mergedPath, 'w');
      try {
        for (let i = 0; i < totalChunks; i++) {
          const partPath = path.join(chunkDir, String(i));
          if (!fs.existsSync(partPath)) {
            throw new Error(`누락된 청크(${i})가 있습니다. 다시 시도해 주세요.`);
          }
          fs.writeSync(fd, fs.readFileSync(partPath));
        }
      } finally {
        fs.closeSync(fd);
      }

      // Cleanup temp chunks
      try { fs.rmSync(chunkDir, { recursive: true, force: true }); } catch {}

      if (ext === '.zip') {
        try {
          const { restoredFiles } = restoreFromZipFile(mergedPath);
          res.json({
            success: true,
            message: `전체 백업 복원 완료! (DB + 사진/파일 ${restoredFiles}개) 서버를 재시작하면 적용됩니다.`,
          });
          return;
        } catch (zipErr: any) {
          try { fs.unlinkSync(mergedPath); } catch {}
          res.status(400).json({ error: zipErr?.message || '유효한 백업 ZIP 파일이 아닙니다.' });
          return;
        }
      }

      if (!isValidSqliteFile(mergedPath)) {
        try { fs.unlinkSync(mergedPath); } catch {}
        res.status(400).json({ error: '유효한 SQLite 데이터베이스 파일이 아닙니다.' });
        return;
      }

      const safeName = `before_upload_restore_${Date.now()}_${crypto.randomBytes(2).toString('hex')}.db`;
      fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, safeName));
      cleanupSqliteWal(DB_PATH);
      fs.copyFileSync(mergedPath, DB_PATH);

      res.json({
        success: true,
        message: 'DB 복원이 완료되었습니다. 서버를 재시작하면 변경사항이 적용됩니다.',
        savedBackup: safeName,
      });
    } catch (error: any) {
      if (mergedPath) {
        try { if (fs.existsSync(mergedPath)) fs.unlinkSync(mergedPath); } catch {}
      }
      try { fs.rmSync(chunkDir, { recursive: true, force: true }); } catch {}
      console.error('Upload complete error:', error);
      res.status(500).json({ error: '복원에 실패했습니다.' });
    }
  }
);

// DELETE /api/backup/:filename
router.delete('/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const resolved = resolveSafeBackupPath(req.params.filename);
    if (!resolved) {
      res.status(404).json({ error: '파일을 찾을 수 없거나 허용되지 않는 경로입니다.' });
      return;
    }
    fs.unlinkSync(resolved.filePath);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: '삭제에 실패했습니다.' });
  }
});

export default router;
