import { Router, Response } from 'express';
import { exec } from 'child_process';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import path from 'path';
import { fileURLToPath } from 'url';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Docker → PROJECT_DIR env, 로컬 → backend/src/routes의 3단계 위
function getProjectDir(): string {
  return process.env.PROJECT_DIR || path.join(__dirname, '..', '..', '..');
}

// GET /api/system/status
router.get('/status', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = getProjectDir();
  exec(`git config --global --add safe.directory "${projectDir}" && cd "${projectDir}" && git log -1 --format="%H|%s|%ai" 2>&1`, (err, stdout) => {
    if (err) {
      res.json({ commit: null, message: 'Git 정보를 불러올 수 없습니다.', date: null });
      return;
    }
    const [hash, message, date] = stdout.trim().split('|');
    res.json({ commit: hash?.slice(0, 7), message, date });
  });
});

// POST /api/system/update
router.post('/update', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = getProjectDir();

  exec(`git config --global --add safe.directory "${projectDir}" && cd "${projectDir}" && git pull origin main 2>&1`, { timeout: 30000 }, (err, stdout) => {
    if (err) {
      res.status(500).json({ error: 'git pull 실패: ' + stdout.trim() });
      return;
    }

    const pullResult = stdout.trim();

    // Zaten güncel mi?
    if (pullResult.includes('Already up to date')) {
      res.json({ status: 'up_to_date', message: '이미 최신 버전입니다.', detail: pullResult });
      return;
    }

    // Güncelleme var - response gönder, ardından rebuild başlat
    res.json({
      status: 'updating',
      message: '업데이트를 시작했습니다. 약 2-3분 후 자동으로 재시작됩니다.',
      detail: pullResult
    });

    // Docker 환경이면 rebuild, 로컬이면 그냥 완료
    if (process.env.PROJECT_DIR) {
      setTimeout(() => {
        exec(
          `git config --global --add safe.directory "${projectDir}" && cd "${projectDir}" && docker compose up -d --build 2>&1`,
          { timeout: 300000 },
          (buildErr, buildStdout) => {
            if (buildErr) console.error('Build error:', buildErr);
            else console.log('Update complete:', buildStdout?.slice(-200));
          }
        );
      }, 500);
    }
  });
});

export default router;
