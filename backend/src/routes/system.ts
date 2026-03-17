import { Router, Response } from 'express';
import { exec } from 'child_process';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();

// GET /api/system/status
router.get('/status', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = process.env.PROJECT_DIR || '/project';
  exec(`cd ${projectDir} && git log -1 --format="%H|%s|%ai" 2>&1`, (err, stdout) => {
    if (err) {
      res.json({ commit: null, message: 'Git bilgisi alınamadı', date: null });
      return;
    }
    const [hash, message, date] = stdout.trim().split('|');
    res.json({ commit: hash?.slice(0, 7), message, date });
  });
});

// POST /api/system/update
router.post('/update', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (_req: AuthRequest, res: Response): Promise<void> => {
  const projectDir = process.env.PROJECT_DIR || '/project';

  // Önce git pull sonucunu al
  exec(`cd ${projectDir} && git pull origin main 2>&1`, { timeout: 30000 }, (err, stdout) => {
    if (err) {
      res.status(500).json({ error: 'Git pull başarısız: ' + stdout });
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

    // Rebuild arka planda
    setTimeout(() => {
      exec(
        `cd ${projectDir} && docker compose up -d --build 2>&1`,
        { timeout: 300000 },
        (buildErr, buildStdout) => {
          if (buildErr) console.error('Build error:', buildErr);
          else console.log('Update complete:', buildStdout?.slice(-200));
        }
      );
    }, 500);
  });
});

export default router;
