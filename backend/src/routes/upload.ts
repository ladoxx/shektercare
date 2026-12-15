import { Router, Request, Response } from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, checkPermission } from '../middleware/auth.js';
import fs from 'fs';
import sharp from 'sharp';

const router = Router();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const uniqueName = `${uuidv4()}${ext}`;
    cb(null, uniqueName);
  },
});

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp'];

const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ALLOWED_MIME_TYPES.includes(file.mimetype) && ALLOWED_EXTENSIONS.includes(ext)) {
    cb(null, true);
  } else {
    cb(new Error('지원하지 않는 파일 형식입니다. JPEG, PNG, GIF, WEBP만 허용됩니다.'));
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

// POST /api/upload/image
router.post('/image', authenticateToken, checkPermission('dog_photo'), upload.single('image'), async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file) {
      res.status(400).json({ error: '파일이 업로드되지 않았습니다.' });
      return;
    }

    const originalPath = req.file.path;
    const baseName = path.basename(req.file.filename, path.extname(req.file.filename));
    const webpFilename = `${baseName}.webp`;
    const webpPath = path.join(uploadsDir, webpFilename);

    try {
      await sharp(originalPath, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(webpPath);
    } finally {
      try { if (fs.existsSync(originalPath)) fs.unlinkSync(originalPath); } catch { /* ignore */ }
    }

    const url = `/uploads/${webpFilename}`;
    res.json({
      url,
      filename: webpFilename,
      originalName: req.file.originalname,
      size: req.file.size,
    });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: '파일 업로드 중 오류가 발생했습니다.' });
  }
});

// POST /api/upload/rotate
// body: { filename: string, degrees: 90 | 180 | 270 }
router.post('/rotate', authenticateToken, checkPermission('dog_photo'), async (req: Request, res: Response): Promise<void> => {
  try {
    const { filename, degrees } = req.body;
    if (typeof filename !== 'string' || !filename || ![90, 180, 270].includes(Number(degrees))) {
      res.status(400).json({ error: '잘못된 요청입니다.' });
      return;
    }

    // Strict filename validation & realpath containment check
    const safeName = path.basename(filename);
    if (safeName !== filename || !/^[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png)$/i.test(safeName)) {
      res.status(400).json({ error: '허용되지 않는 파일명입니다.' });
      return;
    }

    const filePath = path.join(uploadsDir, safeName);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: '파일을 찾을 수 없습니다.' });
      return;
    }

    const realUploadsDir = fs.realpathSync(uploadsDir);
    const realFilePath = fs.realpathSync(filePath);
    if (!realFilePath.startsWith(realUploadsDir + path.sep)) {
      res.status(403).json({ error: '잘못된 파일 경로입니다.' });
      return;
    }

    // 새 파일명으로 저장 → 브라우저 캐시 우회
    const newFilename = `${uuidv4()}.webp`;
    const newFilePath = path.join(uploadsDir, newFilename);

    await sharp(filePath)
      .rotate(Number(degrees))
      .webp({ quality: 85 })
      .toFile(newFilePath);

    fs.unlinkSync(filePath);

    res.json({ url: `/uploads/${newFilename}` });
  } catch (error) {
    console.error('Rotate error:', error);
    res.status(500).json({ error: '회전 처리 중 오류가 발생했습니다.' });
  }
});

export default router;
