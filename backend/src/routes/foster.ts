import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import path from 'path';
import { fileURLToPath } from 'url';
import multer from 'multer';
import fs from 'fs';

const router = Router();
const prisma = new PrismaClient();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsDir = path.join(__dirname, '..', '..', 'uploads', 'foster');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif', '.doc', '.docx']);

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ALLOWED_MIME_TYPES.has(file.mimetype) && ALLOWED_EXTENSIONS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('허용되지 않는 파일 형식입니다. (PDF, 이미지, Word 문서만 가능)'));
    }
  },
});

// GET /api/foster - 임시 보호 목록
router.get('/', authenticateToken, checkPermission('adoption_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, status = 'ACTIVE' } = req.query;
    const where: any = {};
    if (status !== 'ALL') where.status = status;

    const records = await prisma.fosterRecord.findMany({
      where,
      include: {
        dog: {
          include: {
            shelter: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { startDate: 'desc' },
    });

    // 역할별 보호소 필터: SHELTER_MANAGER/STAFF는 자신의 보호소만
    let filtered = records;
    if (req.user?.role === 'SHELTER_MANAGER' || req.user?.role === 'STAFF') {
      const userShelterId = req.user?.shelterId;
      filtered = userShelterId ? records.filter(r => r.dog.shelterId === userShelterId) : [];
    } else if (shelterId) {
      filtered = records.filter(r => r.dog.shelterId === shelterId);
    }

    res.json({ records: filtered });
  } catch (error) {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/foster/:id - 단일 임시 보호 기록
router.get('/:id', authenticateToken, checkPermission('adoption_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const record = await prisma.fosterRecord.findUnique({
      where: { id: req.params.id },
      include: {
        dog: {
          include: {
            shelter: { select: { id: true, name: true } },
            section: { select: { id: true, name: true } },
          },
        },
      },
    });
    if (!record) { res.status(404).json({ error: '기록을 찾을 수 없습니다.' }); return; }
    res.json({ record });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/foster - 임시 보호 시작
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { dogId, fosterName, fosterContact, fosterAddress, notes } = req.body;
    if (!dogId || !fosterName) {
      res.status(400).json({ error: '강아지와 임시 보호자 이름은 필수입니다.' });
      return;
    }

    const dog = await prisma.dog.findUnique({ where: { id: dogId } });
    if (!dog) { res.status(404).json({ error: '강아지를 찾을 수 없습니다.' }); return; }

    const prevCageId = dog.cageId;

    await prisma.$transaction([
      prisma.fosterRecord.create({
        data: {
          id: uuidv4(),
          dogId,
          fosterName,
          fosterContact: fosterContact || null,
          fosterAddress: fosterAddress || null,
          notes: notes || null,
          startDate: new Date(),
          status: 'ACTIVE',
          documents: '[]',
        },
      }),
      prisma.dog.update({
        where: { id: dogId },
        data: { status: 'FOSTER', cageId: null },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId,
          status: 'FOSTER',
          notes: `임시 보호 시작 - ${fosterName}`,
          userId: req.user?.id,
        },
      }),
    ]);

    if (prevCageId) {
      await prisma.cage.update({
        where: { id: prevCageId },
        data: { status: 'EMPTY', lastUpdated: new Date() },
      });
    }

    // 연결된 CARE ADOPT 공개 프로필도 임시보호 중으로 동기화
    await prisma.adoptAnimal.updateMany({
      where: { dogId },
      data: { status: '임시보호 중' },
    });

    res.json({ success: true, message: '임시 보호가 시작되었습니다.' });
  } catch (error) {
    console.error('Foster start error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PATCH /api/foster/:id/end - 임시 보호 종료
router.patch('/:id/end', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const record = await prisma.fosterRecord.findUnique({
      where: { id: req.params.id },
      include: { dog: true },
    });
    if (!record) { res.status(404).json({ error: '기록을 찾을 수 없습니다.' }); return; }

    const { notes, sectionId, cageId } = req.body;

    if (cageId) {
      const cage = await prisma.cage.findUnique({ where: { id: cageId }, include: { dogs: true } });
      if (cage && cage.dogs.length >= cage.capacity) {
        res.status(400).json({ error: '선택한 케이지가 가득 찼습니다.' }); return;
      }
    }

    await prisma.$transaction([
      prisma.fosterRecord.update({
        where: { id: req.params.id },
        data: { status: 'ENDED', endDate: new Date(), notes: notes || record.notes },
      }),
      prisma.dog.update({
        where: { id: record.dogId },
        data: {
          status: 'IN_SHELTER',
          ...(sectionId && { sectionId }),
          cageId: cageId || null,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: record.dogId,
          status: 'IN_SHELTER',
          notes: '임시 보호 종료 - 보호소 복귀',
          userId: req.user?.id,
        },
      }),
    ]);

    if (cageId) {
      await prisma.cage.update({
        where: { id: cageId },
        data: { status: 'OCCUPIED', lastUpdated: new Date() },
      });
    }

    // 연결된 CARE ADOPT 공개 프로필 복귀 동기화
    await prisma.adoptAnimal.updateMany({
      where: { dogId: record.dogId, status: '임시보호 중' },
      data: { status: '임시보호·입양 모집' },
    });

    res.json({ success: true });
  } catch {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/foster/:id/documents - 문서 업로드
router.post('/:id/documents', authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM),
  upload.single('file'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const record = await prisma.fosterRecord.findUnique({ where: { id: req.params.id } });
      if (!record) { res.status(404).json({ error: '기록을 찾을 수 없습니다.' }); return; }
      if (!req.file) { res.status(400).json({ error: '파일이 없습니다.' }); return; }

      const docs = JSON.parse(record.documents || '[]');
      const fileUrl = `/uploads/foster/${req.file.filename}`;
      const newDoc = {
        id: uuidv4(),
        name: req.body.name || req.file.originalname,
        url: fileUrl,
        type: req.file.mimetype,
        uploadedAt: new Date().toISOString(),
      };
      docs.push(newDoc);

      await prisma.fosterRecord.update({
        where: { id: req.params.id },
        data: { documents: JSON.stringify(docs) },
      });

      res.json({ document: newDoc });
    } catch (error) {
      console.error('Document upload error:', error);
      res.status(500).json({ error: '업로드 실패' });
    }
  }
);

// DELETE /api/foster/:id/documents/:docId - 문서 삭제
router.delete('/:id/documents/:docId', authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const record = await prisma.fosterRecord.findUnique({ where: { id: req.params.id } });
      if (!record) { res.status(404).json({ error: '기록을 찾을 수 없습니다.' }); return; }

      const docs = JSON.parse(record.documents || '[]');
      const doc = docs.find((d: any) => d.id === req.params.docId);
      if (doc) {
        // path.basename prevents path traversal attacks (e.g. ../../etc/passwd)
        const safeFilename = path.basename(doc.url);
        const filePath = path.join(uploadsDir, safeFilename);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      }
      const updated = docs.filter((d: any) => d.id !== req.params.docId);
      await prisma.fosterRecord.update({
        where: { id: req.params.id },
        data: { documents: JSON.stringify(updated) },
      });

      res.json({ success: true });
    } catch {
      res.status(500).json({ error: '삭제 실패' });
    }
  }
);

export default router;
