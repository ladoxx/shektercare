import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import fs from 'fs';
import sharp from 'sharp';

const router = Router();
const prisma = new PrismaClient();
const isScoped = (role?: string) => role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const uploadsDir = path.join(__dirname, '..', '..', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/heic',
  'image/heif',
];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.heic', '.heif'];

const fileFilter = (_req: Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();
  // Mobile browsers sometimes send empty ext (blob) or application/octet-stream for camera photos;
  // sharp decodes and validates the actual image buffer before writing to disk.
  const mimeOk = ALLOWED_MIME_TYPES.includes(mime);
  const extOk = ALLOWED_EXTENSIONS.includes(ext);
  if (mimeOk || (extOk && (!mime || mime === 'application/octet-stream'))) {
    cb(null, true);
  } else {
    cb(new Error('지원하지 않는 파일 형식입니다. JPG, PNG, WEBP, GIF, HEIC 이미지만 허용됩니다.'));
  }
};

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB (supports high-res mobile camera photos)
});

// POST /api/upload/image
router.post('/image', authenticateToken, checkPermission('dog_photo'), upload.single('image'), async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: '파일이 업로드되지 않았습니다.' });
      return;
    }

    const webpFilename = `${uuidv4()}.webp`;
    const webpPath = path.join(uploadsDir, webpFilename);

    try {
      await sharp(req.file.buffer, { limitInputPixels: 40_000_000 })
        .rotate()
        .resize({ width: 1200, withoutEnlargement: true })
        .webp({ quality: 85 })
        .toFile(webpPath);
    } catch (sharpErr) {
      console.error('Sharp decode/convert error:', sharpErr);
      res.status(400).json({ error: '이미지 파일을 처리할 수 없습니다. JPG, PNG, WEBP 형식의 사진을 사용해 주세요.' });
      return;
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
router.post('/rotate', authenticateToken, checkPermission('dog_photo'), async (req: AuthRequest, res: Response): Promise<void> => {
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

    if (isScoped(req.user?.role)) {
      if (!req.user?.shelterId) {
        res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
        return;
      }
      const referencedDog = await prisma.dog.findFirst({
        where: {
          shelterId: req.user.shelterId,
          photo: `/uploads/${safeName}`,
        },
        select: { id: true },
      });
      if (!referencedDog) {
        res.status(403).json({ error: '담당 보호소 강아지의 사진만 회전할 수 있습니다.' });
        return;
      }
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
