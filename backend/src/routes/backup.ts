import { Router, Response } from 'express';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import multer from 'multer';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// DATABASE_URL 환경변수에서 실제 DB 경로를 읽어옴
// Docker: file:/app/data/dev.db → /app/data/dev.db
// 로컬:   file:./dev.db          → <backend>/dev.db
const _dbUrl = process.env.DATABASE_URL || 'file:./dev.db';
const _dbRelPath = _dbUrl.replace(/^file:/, '');
const DB_PATH = path.isAbsolute(_dbRelPath)
  ? _dbRelPath
  : path.join(process.cwd(), _dbRelPath);

// 백업 디렉토리는 DB 파일과 같은 폴더(Docker 볼륨 내부) 아래에 위치
// Docker: /app/data/backups (db_data 볼륨에 포함 → 재시작해도 유지)
// 로컬:   <backend>/backups
const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');
export const BACKUP_DIR_PATH = BACKUP_DIR;
const MAX_BACKUPS = 12; // 최대 12개 보관 (주간 백업 약 3개월치)

console.log('[Backup] DB_PATH:', DB_PATH);
console.log('[Backup] BACKUP_DIR:', BACKUP_DIR);

if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });

// 업로드된 백업 파일을 임시 저장
const uploadStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, BACKUP_DIR),
  filename: (_req, file, cb) => {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    const name = `uploaded_${now.getFullYear()}${pad(now.getMonth()+1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}.db`;
    cb(null, name);
  },
});
const uploadBackup = multer({
  storage: uploadStorage,
  limits: { fileSize: 100 * 1024 * 1024 }, // 100MB
  fileFilter: (_req, file, cb) => {
    if (file.originalname.endsWith('.db') || file.mimetype === 'application/octet-stream') {
      cb(null, true);
    } else {
      cb(new Error('.db 파일만 업로드할 수 있습니다.'));
    }
  },
});

function getBackupList() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter(f => f.endsWith('.db'))
    .map(f => {
      const filePath = path.join(BACKUP_DIR, f);
      const stat = fs.statSync(filePath);
      return {
        filename: f,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      };
    })
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function createBackup(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const filename = `backup_${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}.db`;
  const dest = path.join(BACKUP_DIR, filename);

  fs.copyFileSync(DB_PATH, dest);

  // 오래된 백업 자동 삭제
  const all = getBackupList();
  if (all.length > MAX_BACKUPS) {
    all.slice(MAX_BACKUPS).forEach(b => {
      fs.unlinkSync(path.join(BACKUP_DIR, b.filename));
    });
  }

  console.log(`[Backup] 백업 생성: ${filename}`);
  return filename;
}

// GET /api/backup/list
router.get('/list', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const backups = getBackupList();
    res.json({ backups });
  } catch (error) {
    res.status(500).json({ error: '백업 목록을 불러오지 못했습니다.' });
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
    res.json({ success: true, filename, message: '백업이 생성되었습니다.' });
  } catch (error: any) {
    console.error('Backup error:', error);
    res.status(500).json({ error: '백업 생성에 실패했습니다.' });
  }
});

// GET /api/backup/download/:filename
router.get('/download/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const filename = path.basename(req.params.filename); // path traversal 방지
    const filePath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: '파일을 찾을 수 없습니다.' });
      return;
    }
    // Symlink traversal 방지: 실제 경로가 BACKUP_DIR 내부인지 확인
    const realPath = fs.realpathSync(filePath);
    const realBackupDir = fs.realpathSync(BACKUP_DIR);
    if (!realPath.startsWith(realBackupDir + path.sep) && realPath !== realBackupDir) {
      res.status(403).json({ error: '접근이 거부되었습니다.' });
      return;
    }
    res.download(filePath, filename);
  } catch (error) {
    res.status(500).json({ error: '다운로드에 실패했습니다.' });
  }
});

// POST /api/backup/restore/:filename
router.post('/restore/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const filename = path.basename(req.params.filename);
    const filePath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: '파일을 찾을 수 없습니다.' });
      return;
    }
    // SQLite magic bytes 검증 (첫 16바이트: "SQLite format 3\000")
    const SQLITE_MAGIC = Buffer.from('53514c69746520666f726d6174203300', 'hex');
    const header = Buffer.alloc(16);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, header, 0, 16, 0);
    fs.closeSync(fd);
    if (!header.equals(SQLITE_MAGIC)) {
      res.status(400).json({ error: '유효한 SQLite 데이터베이스 파일이 아닙니다.' });
      return;
    }
    // 복원 전 현재 DB를 임시 백업
    const tempName = `before_restore_${Date.now()}.db`;
    fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, tempName));
    // 복원
    fs.copyFileSync(filePath, DB_PATH);
    res.json({ success: true, message: `${filename} 으로 복원되었습니다. 서버를 재시작하면 적용됩니다.` });
  } catch (error) {
    console.error('Restore error:', error);
    res.status(500).json({ error: '복원에 실패했습니다.' });
  }
});

// POST /api/backup/upload-restore — .db 파일 업로드 후 즉시 복원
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

      // SQLite magic bytes 검증
      const SQLITE_MAGIC = Buffer.from('53514c69746520666f726d6174203300', 'hex');
      const header = Buffer.alloc(16);
      const fd = fs.openSync(uploadedPath, 'r');
      fs.readSync(fd, header, 0, 16, 0);
      fs.closeSync(fd);
      if (!header.equals(SQLITE_MAGIC)) {
        fs.unlinkSync(uploadedPath); // 잘못된 파일 즉시 삭제
        res.status(400).json({ error: '유효한 SQLite 데이터베이스 파일이 아닙니다.' });
        return;
      }

      // 복원 전 현재 DB를 자동 백업
      const safeName = `before_upload_restore_${Date.now()}.db`;
      fs.copyFileSync(DB_PATH, path.join(BACKUP_DIR, safeName));

      // 업로드된 파일로 DB 교체
      fs.copyFileSync(uploadedPath, DB_PATH);

      res.json({
        success: true,
        message: '복원이 완료되었습니다. 서버를 재시작하면 변경사항이 적용됩니다.',
        savedBackup: safeName,
      });
    } catch (error) {
      console.error('Upload restore error:', error);
      res.status(500).json({ error: '복원에 실패했습니다.' });
    }
  }
);

// DELETE /api/backup/:filename
router.delete('/:filename', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const filename = path.basename(req.params.filename);
    const filePath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: '파일을 찾을 수 없습니다.' });
      return;
    }
    fs.unlinkSync(filePath);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: '삭제에 실패했습니다.' });
  }
});

export default router;
