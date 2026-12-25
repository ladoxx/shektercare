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
const uploadsBaseDir = path.join(__dirname, '..', '..', 'uploads');
const uploadsDir = path.join(uploadsBaseDir, 'foster');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg', 'image/png', 'image/webp', 'image/gif',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXTENSIONS = new Set(['.pdf', '.jpg', '.jpeg', '.png', '.webp', '.gif', '.doc', '.docx']);

const upload = multer({
  storage: multer.memoryStorage(),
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
    if (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) {
      if (!req.user.shelterId || record.dog.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '해당 보호소의 임시 보호 기록에 접근할 권한이 없습니다.' });
        return;
      }
    }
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
    if (req.user?.role === UserRole.SHELTER_MANAGER) {
      if (!req.user.shelterId || dog.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '담당 보호소의 강아지만 임시 보호 등록할 수 있습니다.' });
        return;
      }
    }

    if (dog.status === 'FOSTER' || dog.status === 'ADOPTED' || dog.status === 'DECEASED') {
      res.status(400).json({ error: '현재 상태에서는 임시 보호를 시작할 수 없습니다.' });
      return;
    }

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
        data: { status: 'FOSTER', isHospital: false, cageId: null },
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
      const remainingCount = await prisma.dog.count({ where: { cageId: prevCageId } });
      await prisma.cage.update({
        where: { id: prevCageId },
        data: { status: remainingCount > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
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
    if (record.status === 'ENDED') {
      res.status(400).json({ error: '이미 종료된 임시 보호 기록입니다.' });
      return;
    }
    if (req.user?.role === UserRole.SHELTER_MANAGER) {
      if (!req.user.shelterId || record.dog.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '담당 보호소의 임시 보호 기록만 종료할 수 있습니다.' });
        return;
      }
    }

    const { notes, sectionId, cageId } = req.body;

    if (sectionId) {
      const section = await prisma.shelterSection.findUnique({
        where: { id: sectionId },
        select: { id: true, shelterId: true },
      });
      if (!section || section.shelterId !== record.dog.shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 구역입니다.' });
        return;
      }
    }

    if (cageId) {
      const cage = await prisma.cage.findUnique({
        where: { id: cageId },
        include: { dogs: true, section: { select: { shelterId: true } } },
      });
      if (!cage || cage.section.shelterId !== record.dog.shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 케이지입니다.' });
        return;
      }
      if (cage.dogs.length >= cage.capacity) {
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
      data: { status: record.dog.fosterEligible ? '임시보호·입양 모집' : '입양 모집' },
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
    let writtenFilePath: string | null = null;
    try {
      const record = await prisma.fosterRecord.findUnique({ where: { id: req.params.id }, include: { dog: { select: { shelterId: true } } } });
      if (!record) {
        res.status(404).json({ error: '기록을 찾을 수 없습니다.' });
        return;
      }
      if (req.user?.role === UserRole.SHELTER_MANAGER) {
        if (!req.user.shelterId || record.dog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소의 임시 보호 기록에만 문서를 업로드할 수 있습니다.' });
          return;
        }
      }
      if (!req.file || !req.file.buffer) { res.status(400).json({ error: '파일이 없습니다.' }); return; }
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(record.dogId)) {
        res.status(400).json({ error: '잘못된 강아지 ID입니다.' });
        return;
      }

      const ext = path.extname(req.file.originalname).toLowerCase();
      const filename = `${uuidv4()}${ext}`;
      const dogFosterDir = path.join(uploadsBaseDir, 'dogs', record.dogId, 'foster');
      if (!fs.existsSync(dogFosterDir)) {
        fs.mkdirSync(dogFosterDir, { recursive: true });
      }
      const destPath = path.join(dogFosterDir, filename);
      fs.writeFileSync(destPath, req.file.buffer);
      writtenFilePath = destPath;

      const docs = JSON.parse(record.documents || '[]');
      const fileUrl = `/uploads/dogs/${record.dogId}/foster/${filename}`;
      const decodedOriginalName = Buffer.from(req.file.originalname, 'latin1').toString('utf8');
      const newDoc = {
        id: uuidv4(),
        name: req.body.name || decodedOriginalName,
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
      if (writtenFilePath && fs.existsSync(writtenFilePath)) {
        try { fs.unlinkSync(writtenFilePath); } catch {}
      }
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
      const record = await prisma.fosterRecord.findUnique({ where: { id: req.params.id }, include: { dog: { select: { shelterId: true } } } });
      if (!record) { res.status(404).json({ error: '기록을 찾을 수 없습니다.' }); return; }
      if (req.user?.role === UserRole.SHELTER_MANAGER) {
        if (!req.user.shelterId || record.dog.shelterId !== req.user.shelterId) {
          res.status(403).json({ error: '담당 보호소의 임시 보호 문서만 삭제할 수 있습니다.' });
          return;
        }
      }

      const docs = JSON.parse(record.documents || '[]');
      const doc = docs.find((d: any) => d.id === req.params.docId);
      if (doc && typeof doc.url === 'string') {
        const dogFosterDir = path.join(uploadsBaseDir, 'dogs', record.dogId, 'foster');
        let targetDir: string | null = null;
        if (doc.url.startsWith('/uploads/foster/')) {
          targetDir = uploadsDir;
        } else if (doc.url.startsWith(`/uploads/dogs/${record.dogId}/foster/`)) {
          targetDir = dogFosterDir;
        }
        if (targetDir && fs.existsSync(targetDir)) {
          // path.basename + realpath prevents path traversal attacks
          const safeFilename = path.basename(doc.url);
          const filePath = path.join(targetDir, safeFilename);
          if (fs.existsSync(filePath)) {
            const realUploadsBase = fs.realpathSync(uploadsBaseDir);
            const realTargetDir = fs.realpathSync(targetDir);
            const realFile = fs.realpathSync(filePath);
            if (
              realFile.startsWith(realUploadsBase + path.sep) &&
              realFile.startsWith(realTargetDir + path.sep)
            ) {
              fs.unlinkSync(realFile);
            }
          }
        }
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
