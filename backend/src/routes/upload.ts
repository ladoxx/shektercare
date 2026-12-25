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
router.post('/image', authenticateToken, checkPermission('dog_photo'), upload.single('image'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (isScoped(req.user?.role) && !req.user?.shelterId) {
      res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
      return;
    }

    if (!req.file || !req.file.buffer) {
      res.status(400).json({ error: '파일이 업로드되지 않았습니다.' });
      return;
    }

    const rawDogId = req.query.dogId ?? req.body?.dogId;
    const dogId = typeof rawDogId === 'string' ? rawDogId.trim() : '';
    let targetDir = uploadsDir;
    let relativePrefix = '';

    if (dogId) {
      if (!/^[a-zA-Z0-9_-]{8,64}$/.test(dogId)) {
        res.status(400).json({ error: '잘못된 강아지 ID입니다.' });
        return;
      }
      const dog = await prisma.dog.findUnique({ where: { id: dogId }, select: { id: true, shelterId: true } });
      if (!dog) {
        res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
        return;
      }
      if (isScoped(req.user?.role)) {
        if (!req.user?.shelterId || dog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소 강아지의 사진만 업로드할 수 있습니다.' });
          return;
        }
      }
      targetDir = path.join(uploadsDir, 'dogs', dogId, 'photos');
      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }
      relativePrefix = `dogs/${dogId}/photos/`;
    }

    const webpFilename = `${uuidv4()}.webp`;
    const webpPath = path.join(targetDir, webpFilename);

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

    const relFilename = `${relativePrefix}${webpFilename}`;
    const url = `/uploads/${relFilename}`;
    res.json({
      url,
      filename: relFilename,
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

    if (filename.includes('..') || filename.includes('\\') || filename.includes('\0')) {
      res.status(400).json({ error: '허용되지 않는 파일명입니다.' });
      return;
    }

    // Allow either top-level `abc.webp` OR `dogs/{dogId}/photos/{uuid}.webp`
    const dogPhotoMatch = /^dogs\/([a-zA-Z0-9_-]{8,64})\/photos\/([a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png))$/i.exec(filename);
    const isTopLevel = path.basename(filename) === filename && /^[a-zA-Z0-9._-]+\.(webp|jpg|jpeg|png)$/i.test(filename);

    if (!dogPhotoMatch && !isTopLevel) {
      res.status(400).json({ error: '허용되지 않는 파일명입니다.' });
      return;
    }

    const dogIdFromPath = dogPhotoMatch ? dogPhotoMatch[1] : null;
    const baseFilename = dogPhotoMatch ? dogPhotoMatch[2] : filename;

    if (isScoped(req.user?.role)) {
      if (!req.user?.shelterId) {
        res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
        return;
      }
      if (dogIdFromPath) {
        const referencedDog = await prisma.dog.findFirst({
          where: {
            id: dogIdFromPath,
            shelterId: req.user.shelterId,
          },
          select: { id: true },
        });
        if (!referencedDog) {
          res.status(403).json({ error: '담당 보호소 강아지의 사진만 회전할 수 있습니다.' });
          return;
        }
      } else {
        const targetUrl = `/uploads/${baseFilename}`;
        const referencedDog = await prisma.dog.findFirst({
          where: {
            shelterId: req.user.shelterId,
            OR: [
              { photo: targetUrl },
              { photos: { contains: targetUrl } },
            ],
          },
          select: { id: true },
        });
        if (!referencedDog) {
          res.status(403).json({ error: '담당 보호소 강아지의 사진만 회전할 수 있습니다.' });
          return;
        }
      }
    }

    const targetDir = dogIdFromPath
      ? path.join(uploadsDir, 'dogs', dogIdFromPath, 'photos')
      : uploadsDir;
    const filePath = path.join(targetDir, baseFilename);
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
    const newFilePath = path.join(targetDir, newFilename);

    await sharp(realFilePath, { limitInputPixels: 40_000_000 })
      .rotate(Number(degrees))
      .webp({ quality: 85 })
      .toFile(newFilePath);

    fs.unlinkSync(realFilePath);

    const newRelPath = dogIdFromPath ? `dogs/${dogIdFromPath}/photos/${newFilename}` : newFilename;
    res.json({ url: `/uploads/${newRelPath}` });
  } catch (error) {
    console.error('Rotate error:', error);
    res.status(500).json({ error: '회전 처리 중 오류가 발생했습니다.' });
  }
});

export default router;
