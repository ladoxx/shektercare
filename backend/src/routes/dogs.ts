import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import multer from 'multer';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

const isScoped = (role?: string) => role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;
const isUnauthorizedShelter = (user: AuthRequest['user'], targetShelterId?: string | null) =>
  isScoped(user?.role) && (!user?.shelterId || !targetShelterId || targetShelterId !== user.shelterId);

async function syncCageStatus(db: any, cageId: string): Promise<void> {
  const count = await db.dog.count({ where: { cageId } });
  await db.cage.update({
    where: { id: cageId },
    data: { status: count > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
  });
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsBaseDir = path.join(__dirname, '..', '..', 'uploads');
const medicalUploadsDir = path.join(uploadsBaseDir, 'medical');
if (!fs.existsSync(medicalUploadsDir)) fs.mkdirSync(medicalUploadsDir, { recursive: true });

function sanitizePhotoUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/uploads/')) {
    const normalized = path.posix.normalize(trimmed.replace(/\\/g, '/'));
    if (!normalized.startsWith('/uploads/') || normalized.includes('..') || normalized.includes('\0')) {
      return '';
    }
    return normalized;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return trimmed;
    }
  } catch {
    // invalid URL
  }
  return '';
}

function sanitizeDogPhotos(arr: unknown): string[] {
  if (!Array.isArray(arr)) return [];
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    const clean = sanitizePhotoUrl(item);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      unique.push(clean);
      if (unique.length >= 5) break;
    }
  }
  return unique;
}

function parsePhotos(raw: unknown, fallbackPhoto?: string | null): string[] {
  let parsed: unknown = [];
  if (Array.isArray(raw)) {
    parsed = raw;
  } else if (typeof raw === 'string' && raw.trim()) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = [];
    }
  }
  const clean = sanitizeDogPhotos(parsed);
  if (clean.length === 0 && fallbackPhoto) {
    const cleanFallback = sanitizePhotoUrl(fallbackPhoto);
    if (cleanFallback) return [cleanFallback];
  }
  return clean;
}

function formatDog<T extends { photo?: string | null; photos?: unknown }>(dog: T) {
  return {
    ...dog,
    photos: parsePhotos(dog.photos, dog.photo),
  };
}

function validateMedicalAttachments(
  raw: unknown,
  dogId: string,
  allowedLegacyUrls: Set<string> = new Set()
): { valid: true; attachments: any[] } | { valid: false } {
  if (raw === undefined || raw === null) return { valid: true, attachments: [] };
  if (!Array.isArray(raw)) return { valid: false };
  const requiredPrefix = `/uploads/dogs/${dogId}/medical/`;
  const normalizedList: any[] = [];
  for (const item of raw) {
    if (typeof item === 'string') {
      const normalized = path.posix.normalize(item.trim().replace(/\\/g, '/'));
      if (!normalized || normalized.includes('..') || normalized.includes('\0')) return { valid: false };
      if (!normalized.startsWith(requiredPrefix) && !allowedLegacyUrls.has(normalized)) return { valid: false };
      normalizedList.push(normalized);
    } else if (item && typeof item === 'object' && typeof (item as any).url === 'string') {
      const normalized = path.posix.normalize((item as any).url.trim().replace(/\\/g, '/'));
      if (!normalized || normalized.includes('..') || normalized.includes('\0')) return { valid: false };
      if (!normalized.startsWith(requiredPrefix) && !allowedLegacyUrls.has(normalized)) return { valid: false };
      normalizedList.push({ ...item, url: normalized });
    } else {
      return { valid: false };
    }
  }
  return { valid: true, attachments: normalizedList };
}

const MEDICAL_ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'application/pdf',
]);
const MEDICAL_ALLOWED_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.pdf']);

const medicalUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (MEDICAL_ALLOWED_MIMES.has(file.mimetype) && MEDICAL_ALLOWED_EXTS.has(ext)) {
      cb(null, true);
    } else {
      cb(new Error('이미지(JPG, PNG, WEBP) 또는 PDF 파일만 업로드할 수 있습니다.'));
    }
  },
});

// GET /api/dogs
router.get('/', authenticateToken, checkPermission('dog_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, sectionId, status, search, page = '1', limit = '50', fosterEligible, noRegistration, export: isExport } = req.query;
    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const maxLimit = isExport === 'true' ? 5000 : 200;
    const limitNum = Math.min(maxLimit, Math.max(1, parseInt(limit as string) || 50));
    const skip = (pageNum - 1) * limitNum;

    const where: any = {};
    if (shelterId) where.shelterId = shelterId as string;
    if (sectionId) where.sectionId = sectionId as string;
    if (status) {
      where.status = status as string;
    } else {
      // 기본 목록에서 사망 개체 제외
      where.status = { not: 'DECEASED' } as any;
    }
    if (search) {
      where.OR = [
        { name: { contains: search as string } },
        { breed: { contains: search as string } },
        { registrationNumber: { contains: search as string } },
      ];
    }
    if (fosterEligible === 'true') where.fosterEligible = true;
    if (noRegistration === 'true') {
      const noChipOr = [{ registrationNumber: null }, { registrationNumber: '' }];
      if (where.OR) {
        // search 조건과 AND로 결합
        where.AND = [{ OR: where.OR }, { OR: noChipOr }];
        delete where.OR;
      } else {
        where.OR = noChipOr;
      }
    }

    // SHELTER_MANAGER and STAFF can only see their shelter's dogs
    if (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) {
      // Force to user's shelter; if no shelter assigned, return nothing
      where.shelterId = req.user.shelterId || '__NONE__';
    }

    const [dogs, total] = await Promise.all([
      prisma.dog.findMany({
        where,
        skip,
        take: limitNum,
        orderBy: { createdAt: 'desc' },
        include: {
          shelter: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          cage: { select: { id: true, number: true } },
        },
      }),
      prisma.dog.count({ where }),
    ]);

    res.json({ dogs: dogs.map(formatDog), total, page: parseInt(page as string), limit: parseInt(limit as string) });
  } catch (error) {
    console.error('Get dogs error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs
router.post('/', authenticateToken, checkPermission('dog_create'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      name, photo, photos, registrationNumber, breed, gender, age, weight, color,
      character, healthStatus, vaccineStatus, neutered, arrivalDate,
      shelterId, sectionId, cageId, status, specialCare, notes,
    } = req.body;

    if (!name || !shelterId) {
      res.status(400).json({ error: '이름과 보호소는 필수입니다.' });
      return;
    }

    // 빈 문자열 → null 정규화
    const normalizedRegNum = registrationNumber?.trim() || null;

    // 등록번호 중복 확인
    if (normalizedRegNum) {
      const dup = await prisma.dog.findFirst({ where: { registrationNumber: normalizedRegNum } });
      if (dup) {
        res.status(409).json({ error: `이미 등록된 번호입니다: "${normalizedRegNum}" (${dup.name})` });
        return;
      }
    }

    // SHELTER_MANAGER/STAFF는 자신의 보호소에만 강아지 등록 가능 (fail-closed)
    if (isUnauthorizedShelter(req.user, shelterId)) {
      res.status(403).json({ error: '자신의 보호소에만 강아지를 등록할 수 있습니다.' });
      return;
    }

    const parsedAge = age !== undefined && age !== null && age !== '' ? parseInt(String(age), 10) : null;
    const parsedWeight = weight !== undefined && weight !== null && weight !== '' ? parseFloat(String(weight)) : null;

    let cleanPhotos: string[] = [];
    if (photos !== undefined) {
      cleanPhotos = sanitizeDogPhotos(photos);
    } else if (photo) {
      const cleanSingle = sanitizePhotoUrl(photo);
      if (cleanSingle) cleanPhotos = [cleanSingle];
    }

    const dogData: any = {
      id: uuidv4(),
      name,
      photo: cleanPhotos[0] || null,
      photos: JSON.stringify(cleanPhotos),
      registrationNumber: normalizedRegNum,
      breed,
      gender: gender || 'MALE',
      age: parsedAge !== null && !Number.isNaN(parsedAge) ? parsedAge : null,
      weight: parsedWeight !== null && !Number.isNaN(parsedWeight) ? parsedWeight : null,
      color,
      character,
      healthStatus,
      vaccineStatus,
      neutered: neutered || false,
      arrivalDate: arrivalDate ? new Date(arrivalDate) : new Date(),
      shelterId,
      sectionId,
      status: status || 'IN_SHELTER',
      specialCare: specialCare || false,
      notes,
    };

    if (sectionId) {
      const section = await prisma.shelterSection.findUnique({
        where: { id: sectionId },
        select: { id: true, shelterId: true },
      });
      if (!section || section.shelterId !== shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 구역입니다.' });
        return;
      }
    }

    if (cageId) {
      const cage = await prisma.cage.findUnique({
        where: { id: cageId },
        include: {
          _count: { select: { dogs: true } },
          section: { select: { shelterId: true } },
        },
      });
      if (!cage || cage.section.shelterId !== shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 케이지입니다.' });
        return;
      }
      if (cage._count.dogs < cage.capacity) {
        dogData.cageId = cageId;
      }
    }

    const dog = await prisma.dog.create({
      data: dogData,
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
      },
    });

    if (cageId && dogData.cageId) {
      await prisma.cage.update({
        where: { id: cageId },
        data: { status: 'OCCUPIED', lastUpdated: new Date() },
      });
    }

    await prisma.dogStatusLog.create({
      data: {
        id: uuidv4(),
        dogId: dog.id,
        status: dog.status,
        notes: '등록',
        userId: req.user?.id,
      },
    });

    res.status(201).json(formatDog(dog));
  } catch (error) {
    console.error('Create dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/bulk - 강아지 목록 일괄 등록
router.post('/bulk', authenticateToken, checkPermission('dog_create'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, dogs } = req.body;

    if (!shelterId) {
      res.status(400).json({ error: '보호소를 선택해주세요.' });
      return;
    }

    if (!Array.isArray(dogs) || dogs.length === 0) {
      res.status(400).json({ error: '등록할 강아지 목록이 비어 있습니다.' });
      return;
    }

    if (dogs.length > 200) {
      res.status(400).json({ error: '한 번에 최대 200마리까지 등록할 수 있습니다.' });
      return;
    }

    // SHELTER_MANAGER/STAFF는 자신의 보호소에만 강아지 등록 가능 (fail-closed)
    if (isUnauthorizedShelter(req.user, shelterId)) {
      res.status(403).json({ error: '자신의 보호소에만 강아지를 등록할 수 있습니다.' });
      return;
    }

    const shelter = await prisma.shelter.findUnique({ where: { id: shelterId }, select: { id: true } });
    if (!shelter) {
      res.status(404).json({ error: '보호소를 찾을 수 없습니다.' });
      return;
    }

    // 유효성 검사 및 정규화
    const normalizedDogs: any[] = [];
    const seenRegNums = new Set<string>();
    const duplicateInBatch: string[] = [];

    for (let i = 0; i < dogs.length; i++) {
      const item = dogs[i];
      const name = typeof item?.name === 'string' ? item.name.trim() : '';
      if (!name) {
        res.status(400).json({ error: `${i + 1}번째 행의 강아지 이름이 비어 있습니다.` });
        return;
      }

      const normalizedRegNum = typeof item.registrationNumber === 'string' && item.registrationNumber.trim()
        ? item.registrationNumber.trim()
        : null;

      if (normalizedRegNum) {
        if (seenRegNums.has(normalizedRegNum)) {
          duplicateInBatch.push(normalizedRegNum);
        }
        seenRegNums.add(normalizedRegNum);
      }

      const parsedAge = item.age !== undefined && item.age !== null && item.age !== ''
        ? parseInt(String(item.age), 10)
        : null;
      const parsedWeight = item.weight !== undefined && item.weight !== null && item.weight !== ''
        ? parseFloat(String(item.weight))
        : null;

      const ALLOWED_STATUSES = new Set(['IN_SHELTER', 'HOSPITAL', 'TREATMENT', 'QUARANTINE', 'FOSTER', 'ADOPTED', 'RETURNED']);
      const statusVal = item.status ? String(item.status) : 'IN_SHELTER';
      if (!ALLOWED_STATUSES.has(statusVal)) {
        res.status(400).json({ error: `${i + 1}번째 행의 상태 값이 올바르지 않습니다: "${statusVal}"` });
        return;
      }

      let arrivalDateObj = new Date();
      if (item.arrivalDate) {
        arrivalDateObj = new Date(item.arrivalDate);
        if (Number.isNaN(arrivalDateObj.getTime())) {
          res.status(400).json({ error: `${i + 1}번째 행의 입소일 형식이 올바르지 않습니다.` });
          return;
        }
      }

      normalizedDogs.push({
        id: uuidv4(),
        name,
        photo: sanitizePhotoUrl(item.photo) || null,
        registrationNumber: normalizedRegNum,
        breed: typeof item.breed === 'string' && item.breed.trim() ? item.breed.trim() : null,
        gender: item.gender === 'FEMALE' ? 'FEMALE' : 'MALE',
        age: parsedAge !== null && !Number.isNaN(parsedAge) ? parsedAge : null,
        weight: parsedWeight !== null && !Number.isNaN(parsedWeight) ? parsedWeight : null,
        color: typeof item.color === 'string' && item.color.trim() ? item.color.trim() : null,
        character: typeof item.character === 'string' && item.character.trim() ? item.character.trim() : null,
        healthStatus: typeof item.healthStatus === 'string' && item.healthStatus.trim() ? item.healthStatus.trim() : null,
        vaccineStatus: typeof item.vaccineStatus === 'string' && item.vaccineStatus.trim() ? item.vaccineStatus.trim() : null,
        neutered: Boolean(item.neutered),
        arrivalDate: arrivalDateObj,
        shelterId,
        sectionId: null,
        cageId: null,
        status: statusVal,
        specialCare: Boolean(item.specialCare),
        notes: typeof item.notes === 'string' && item.notes.trim() ? item.notes.trim() : null,
      });
    }

    if (duplicateInBatch.length > 0) {
      res.status(409).json({ error: `목록 내 중복된 등록번호가 있습니다: ${duplicateInBatch.join(', ')}` });
      return;
    }

    if (seenRegNums.size > 0) {
      const existingDups = await prisma.dog.findMany({
        where: { registrationNumber: { in: Array.from(seenRegNums) } },
        select: { registrationNumber: true, name: true },
      });
      if (existingDups.length > 0) {
        const dupList = existingDups.map(d => `"${d.registrationNumber}" (${d.name})`).join(', ');
        res.status(409).json({ error: `이미 등록된 번호가 있습니다: ${dupList}` });
        return;
      }
    }

    const createdDogs = await prisma.$transaction(async (tx) => {
      const results = [];
      for (const dogData of normalizedDogs) {
        const created = await tx.dog.create({
          data: dogData,
          include: {
            shelter: { select: { id: true, name: true } },
          },
        });
        await tx.dogStatusLog.create({
          data: {
            id: uuidv4(),
            dogId: created.id,
            status: created.status,
            notes: '일괄 등록',
            userId: req.user?.id,
          },
        });
        results.push(created);
      }
      return results;
    });

    res.status(201).json({ createdCount: createdDogs.length, dogs: createdDogs });
  } catch (error) {
    console.error('Bulk create dogs error:', error);
    res.status(500).json({ error: '일괄 등록 중 서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/bulk-action - 선택된 강아지 일괄 상태변경 / 보호소 이동 / 삭제
router.post('/bulk-action', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { action, dogIds, status, newShelterId } = req.body;

    if (!Array.isArray(dogIds) || dogIds.length === 0) {
      res.status(400).json({ error: '대상 강아지를 선택해주세요.' });
      return;
    }

    const role = req.user?.role;
    const isAdmin = role === UserRole.SUPER_ADMIN || role === UserRole.SHELTER_ADMIN;
    const isManager = role === UserRole.SHELTER_MANAGER;

    if (!isAdmin && !isManager) {
      res.status(403).json({ error: '일괄 작업 권한이 없습니다.' });
      return;
    }

    if (isScoped(role) && !req.user?.shelterId) {
      res.status(403).json({ error: '보호소가 배정되지 않은 계정입니다.' });
      return;
    }

    const targetDogs = await prisma.dog.findMany({
      where: {
        id: { in: dogIds },
        ...(isScoped(role) ? { shelterId: req.user!.shelterId! } : {}),
      },
      select: { id: true, status: true, shelterId: true, cageId: true },
    });

    if (targetDogs.length === 0) {
      res.status(404).json({ error: '처리할 수 있는 강아지가 없습니다.' });
      return;
    }

    const validIds = targetDogs.map(d => d.id);

    if (action === 'status') {
      if (status === 'FOSTER') {
        res.status(400).json({ error: '임시 보호는 개별 임시 보호 등록 메뉴를 이용해 주세요.' });
        return;
      }
      const ALLOWED = new Set(['IN_SHELTER', 'HOSPITAL', 'TREATMENT', 'QUARANTINE']);
      if (!status || !ALLOWED.has(status)) {
        res.status(400).json({ error: '올바른 상태를 선택해주세요.' });
        return;
      }
      const leavingFosterIds = targetDogs.filter(d => d.status === 'FOSTER').map(d => d.id);
      await prisma.$transaction([
        prisma.dog.updateMany({
          where: { id: { in: validIds } },
          data: {
            status,
            isHospital: status === 'HOSPITAL',
            ...(status === 'HOSPITAL' ? { hospitalDate: new Date() } : {}),
          },
        }),
        ...(leavingFosterIds.length > 0
          ? [
              prisma.fosterRecord.updateMany({
                where: { dogId: { in: leavingFosterIds }, status: 'ACTIVE' },
                data: { status: 'ENDED', endDate: new Date() },
              }),
            ]
          : []),
        ...validIds.map(dogId =>
          prisma.dogStatusLog.create({
            data: {
              id: uuidv4(),
              dogId,
              status,
              notes: '일괄 상태 변경',
              userId: req.user?.id,
            },
          })
        ),
      ]);
      if (status === 'IN_SHELTER') {
        await prisma.adoptAnimal.updateMany({
          where: { dogId: { in: validIds }, status: '임시보호 중' },
          data: { status: '임시보호·입양 모집' },
        });
      }
      res.json({ updatedCount: validIds.length });
      return;
    }

    if (action === 'transfer') {
      if (!newShelterId) {
        res.status(400).json({ error: '이동할 보호소를 선택해주세요.' });
        return;
      }
      if (isUnauthorizedShelter(req.user, newShelterId)) {
        res.status(403).json({ error: '다른 보호소로 이송할 권한이 없습니다.' });
        return;
      }
      const toShelter = await prisma.shelter.findUnique({ where: { id: newShelterId }, select: { id: true, name: true } });
      if (!toShelter) {
        res.status(404).json({ error: '이동할 보호소를 찾을 수 없습니다.' });
        return;
      }
      const oldCageIds = Array.from(new Set(targetDogs.map(d => d.cageId).filter(Boolean) as string[]));
      await prisma.$transaction(async (tx) => {
        await tx.dog.updateMany({
          where: { id: { in: validIds } },
          data: { shelterId: newShelterId, sectionId: null, cageId: null },
        });
        for (const d of targetDogs) {
          await tx.dogStatusLog.create({
            data: {
              id: uuidv4(),
              dogId: d.id,
              status: d.status,
              notes: `일괄 보호소 이동 → ${toShelter.name}`,
              userId: req.user?.id,
            },
          });
        }
        for (const cageId of oldCageIds) {
          await syncCageStatus(tx, cageId);
        }
      });
      res.json({ updatedCount: validIds.length });
      return;
    }

    if (action === 'delete') {
      if (!isAdmin) {
        res.status(403).json({ error: '일괄 삭제는 관리자만 가능합니다.' });
        return;
      }
      const oldCageIds = Array.from(new Set(targetDogs.map(d => d.cageId).filter(Boolean) as string[]));
      const deleted = await prisma.$transaction(async (tx) => {
        const result = await tx.dog.deleteMany({ where: { id: { in: validIds } } });
        for (const cageId of oldCageIds) {
          await syncCageStatus(tx, cageId);
        }
        await tx.adoptAnimal.updateMany({
          where: { dogId: { in: validIds } },
          data: { status: '비공개', dogId: null },
        });
        return result;
      });
      res.json({ deletedCount: deleted.count });
      return;
    }

    res.status(400).json({ error: '지원하지 않는 작업입니다.' });
  } catch (error) {
    console.error('Bulk action error:', error);
    res.status(500).json({ error: '일괄 처리 중 서버 오류가 발생했습니다.' });
  }
});

// GET /api/dogs/hospital/list - 현재 병원 입원 중인 강아지 목록
router.get('/hospital/list', authenticateToken, checkPermission('hospital_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId: filterShelterId } = req.query;
    const where: any = { status: 'HOSPITAL' };

    if (req.user?.role === 'SHELTER_MANAGER' || req.user?.role === 'STAFF') {
      where.shelterId = req.user?.shelterId || '__NONE__';
    } else if (filterShelterId) {
      where.shelterId = filterShelterId as string;
    }

    const dogs = await prisma.dog.findMany({
      where,
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        hospitalRecords: { orderBy: { hospitalDate: 'desc' }, take: 1 },
        statusLogs: {
          where: { status: 'HOSPITAL' },
          orderBy: { createdAt: 'desc' },
          take: 1,
          include: { user: { select: { id: true, name: true } } },
        },
      },
      orderBy: { hospitalDate: 'desc' },
    });

    res.json({ dogs });
  } catch (error) {
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/dogs/:id
router.get('/:id', authenticateToken, checkPermission('dog_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
        statusLogs: {
          orderBy: { createdAt: 'desc' },
          include: {
            user: { select: { id: true, name: true } },
          },
        },
        hospitalRecords: { orderBy: { hospitalDate: 'desc' } },
        adoptionRecord: true,
      },
    });

    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    // SHELTER_MANAGER/STAFF는 자신의 보호소 강아지만 조회 가능 (fail-closed)
    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    res.json(formatDog(dog));
  } catch (error) {
    console.error('Get dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/dogs/:id
router.put('/:id', authenticateToken, checkPermission('dog_edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      name, photo, photos, registrationNumber, breed, gender, age, weight, color,
      character, healthStatus, vaccineStatus, neutered, arrivalDate,
      shelterId, sectionId, specialCare, fosterEligible, notes,
    } = req.body;

    const existing = await prisma.dog.findUnique({
      where: { id },
      select: { shelterId: true, sectionId: true, cageId: true, photo: true, photos: true },
    });
    if (!existing) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    // SHELTER_MANAGER / STAFF는 자신의 보호소 강아지만 수정 가능 (fail-closed)
    if (isUnauthorizedShelter(req.user, existing.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    // registrationNumber가 명시적으로 전달된 경우에만 정규화 및 중복 확인
    const hasRegNumField = registrationNumber !== undefined;
    const normalizedRegNum = hasRegNumField ? (registrationNumber?.trim() || null) : undefined;

    if (normalizedRegNum) {
      const dup = await prisma.dog.findFirst({ where: { registrationNumber: normalizedRegNum, NOT: { id } } });
      if (dup) {
        res.status(409).json({ error: `이미 등록된 번호입니다: "${normalizedRegNum}" (${dup.name})` });
        return;
      }
    }

    // shelterId 변경은 SUPER_ADMIN만 가능
    const resolvedShelterId = req.user?.role === UserRole.SUPER_ADMIN ? shelterId : undefined;
    const targetShelterId = resolvedShelterId || existing.shelterId;
    if (sectionId) {
      const section = await prisma.shelterSection.findUnique({
        where: { id: sectionId },
        select: { id: true, shelterId: true },
      });
      if (!section || section.shelterId !== targetShelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 구역입니다.' });
        return;
      }
    }
    const shelterChanged = resolvedShelterId !== undefined && resolvedShelterId !== existing.shelterId;
    const sectionChanged = sectionId !== undefined && sectionId !== existing.sectionId;
    const shouldClearCage = (shelterChanged || sectionChanged) && Boolean(existing.cageId);

    const resolvedAge = age === undefined
      ? undefined
      : (age === null || age === '' ? null : (Number.isNaN(parseInt(String(age), 10)) ? undefined : parseInt(String(age), 10)));
    const resolvedWeight = weight === undefined
      ? undefined
      : (weight === null || weight === '' ? null : (Number.isNaN(parseFloat(String(weight))) ? undefined : parseFloat(String(weight))));

    let resolvedPhoto: string | null | undefined = undefined;
    let resolvedPhotosJson: string | undefined = undefined;
    if (photos !== undefined) {
      const cleanPhotos = sanitizeDogPhotos(photos);
      resolvedPhotosJson = JSON.stringify(cleanPhotos);
      resolvedPhoto = cleanPhotos[0] || null;
    } else if (photo !== undefined) {
      const cleanCover = sanitizePhotoUrl(photo);
      const existingGallery = parsePhotos(existing.photos, existing.photo);
      const extraPhotos = existingGallery.filter((u) => u !== existing.photo && u !== cleanCover);
      if (cleanCover) {
        const merged = [cleanCover, ...extraPhotos].slice(0, 5);
        resolvedPhoto = cleanCover;
        resolvedPhotosJson = JSON.stringify(merged);
      } else {
        resolvedPhoto = null;
        resolvedPhotosJson = JSON.stringify(extraPhotos.slice(0, 5));
      }
    }

    const dog = await prisma.$transaction(async (tx) => {
      const updated = await tx.dog.update({
        where: { id },
        data: {
          name,
          ...(resolvedPhoto !== undefined && { photo: resolvedPhoto }),
          ...(resolvedPhotosJson !== undefined && { photos: resolvedPhotosJson }),
          ...(hasRegNumField && { registrationNumber: normalizedRegNum }),
          breed,
          gender,
          ...(resolvedAge !== undefined && { age: resolvedAge }),
          ...(resolvedWeight !== undefined && { weight: resolvedWeight }),
          color,
          character,
          healthStatus,
          vaccineStatus,
          neutered,
          arrivalDate: arrivalDate ? new Date(arrivalDate) : undefined,
          ...(resolvedShelterId !== undefined && { shelterId: resolvedShelterId }),
          ...(shelterChanged && sectionId === undefined ? { sectionId: null } : { sectionId }),
          ...(shouldClearCage && { cageId: null }),
          specialCare,
          fosterEligible,
          notes,
        },
        include: {
          shelter: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          cage: { select: { id: true, number: true } },
        },
      });
      if (shouldClearCage && existing.cageId) {
        await syncCageStatus(tx, existing.cageId);
      }
      return updated;
    });

    res.json(formatDog(dog));
  } catch (error) {
    console.error('Update dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/dogs/:id
router.delete('/:id', authenticateToken, checkPermission('dog_delete'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    await prisma.$transaction(async (tx) => {
      await tx.dog.delete({ where: { id } });
      if (dog.cageId) {
        await syncCageStatus(tx, dog.cageId);
      }
      await tx.adoptAnimal.updateMany({
        where: { dogId: id },
        data: { status: '비공개', dogId: null },
      });
    });
    res.json({ message: '강아지 정보가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/hospital
router.post('/:id/hospital', authenticateToken, checkPermission('hospital_admit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reason, notes, hospitalName, department } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    const hospitalDate = new Date();

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'HOSPITAL',
          isHospital: true,
          hospitalDate,
        },
      }),
      prisma.hospitalRecord.create({
        data: {
          id: uuidv4(),
          dogId: id,
          hospitalName: hospitalName || null,
          department: department || null,
          hospitalDate,
          reason,
          notes,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: id,
          status: 'HOSPITAL',
          notes: reason || '병원 이송',
          userId: req.user?.id,
        },
      }),
    ]);

    if (dog.cageId) {
      const otherDogsInCage = await prisma.dog.count({
        where: { cageId: dog.cageId, id: { not: id } },
      });
      if (otherDogsInCage === 0) {
        await prisma.cage.update({
          where: { id: dog.cageId },
          data: { status: 'HOSPITAL', lastUpdated: new Date() },
        });
      }
    }

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
        hospitalRecords: { orderBy: { hospitalDate: 'desc' }, take: 1 },
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Hospital dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/return
router.post('/:id/return', authenticateToken, checkPermission('hospital_discharge'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    const returnDate = new Date();

    const latestHospitalRecord = await prisma.hospitalRecord.findFirst({
      where: { dogId: id, returnDate: null },
      orderBy: { hospitalDate: 'desc' },
    });

    const updates: any[] = [
      prisma.dog.update({
        where: { id },
        data: {
          status: 'IN_SHELTER',
          isHospital: false,
          returnDate,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: id,
          status: 'RETURNED',
          notes: notes || '보호소 복귀',
          userId: req.user?.id,
        },
      }),
    ];

    if (latestHospitalRecord) {
      const trimmedNotes = typeof notes === 'string' ? notes.trim() : '';
      const mergedNotes = latestHospitalRecord.notes && trimmedNotes
        ? `${latestHospitalRecord.notes}\n[복귀] ${trimmedNotes}`
        : (latestHospitalRecord.notes || trimmedNotes || null);
      updates.push(
        prisma.hospitalRecord.update({
          where: { id: latestHospitalRecord.id },
          data: { returnDate, notes: mergedNotes },
        })
      );
    }

    await prisma.$transaction(updates);

    if (dog.cageId) {
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: 'OCCUPIED', lastUpdated: new Date() },
      });
    }

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Return dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/dogs/:id/logs
router.get('/:id/logs', authenticateToken, checkPermission('dog_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dog = await prisma.dog.findUnique({ where: { id }, select: { id: true, shelterId: true } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }
    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    const logs = await prisma.dogStatusLog.findMany({
      where: { dogId: id },
      orderBy: { createdAt: 'desc' },
      include: {
        user: { select: { id: true, name: true } },
      },
    });

    res.json(logs);
  } catch (error) {
    console.error('Get logs error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/adopt
router.post('/:id/adopt', authenticateToken, checkPermission('adoption_start'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { adopterName, adopterContact, notes } = req.body;

    if (!adopterName) {
      res.status(400).json({ error: '입양자 이름은 필수입니다.' });
      return;
    }

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    if (dog.status === 'DECEASED' || dog.status === 'ADOPTED') {
      res.status(400).json({ error: '이미 입양되었거나 사망한 강아지는 입양 처리할 수 없습니다.' });
      return;
    }

    const adoptionDate = new Date();

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'ADOPTED',
          adopted: true,
          isHospital: false,
          adoptionDate,
          cageId: null,
        },
      }),
      prisma.adoptionRecord.upsert({
        where: { dogId: id },
        create: {
          id: uuidv4(),
          dogId: id,
          adopterName,
          adopterContact,
          adoptionDate,
          notes,
        },
        update: {
          adopterName,
          adopterContact,
          adoptionDate,
          notes,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: id,
          status: 'ADOPTED',
          notes: `입양: ${adopterName}`,
          userId: req.user?.id,
        },
      }),
    ]);

    if (dog.cageId) {
      const remaining = await prisma.dog.count({ where: { cageId: dog.cageId } });
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: remaining > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
      });
    }

    // 임시 보호 중이었다면 foster 기록 종료
    await prisma.fosterRecord.updateMany({
      where: { dogId: id, status: 'ACTIVE' },
      data: { status: 'ENDED', endDate: new Date() },
    });

    // 연결된 CARE ADOPT 공개 프로필도 입양 완료로 동기화
    await prisma.adoptAnimal.updateMany({
      where: { dogId: id },
      data: {
        status: '입양 완료',
        adopter: adopterName,
        adoptDate: adoptionDate.toISOString().slice(0, 10),
      },
    });

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        adoptionRecord: true,
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Adopt dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/unadopt  (입양 취소)
router.post('/:id/unadopt', authenticateToken, checkPermission('adoption_start'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { sectionId, cageId } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    if (dog.status !== 'ADOPTED') {
      res.status(400).json({ error: '입양 완료 상태의 강아지만 입양 취소할 수 있습니다.' });
      return;
    }

    if (sectionId) {
      const section = await prisma.shelterSection.findUnique({
        where: { id: sectionId },
        select: { id: true, shelterId: true },
      });
      if (!section || section.shelterId !== dog.shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 구역입니다.' });
        return;
      }
    }

    if (cageId) {
      const cage = await prisma.cage.findUnique({
        where: { id: cageId },
        include: {
          _count: { select: { dogs: true } },
          section: { select: { shelterId: true } },
        },
      });
      if (!cage || cage.section.shelterId !== dog.shelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 케이지입니다.' });
        return;
      }
      if (cage._count.dogs >= cage.capacity) {
        res.status(400).json({ error: '선택한 케이지가 가득 찼습니다.' }); return;
      }
    }

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'IN_SHELTER',
          adopted: false,
          adoptionDate: null,
          ...(sectionId && { sectionId }),
          cageId: cageId || null,
        },
      }),
      prisma.adoptionRecord.deleteMany({
        where: { dogId: id },
      }),
      prisma.adoptAnimal.updateMany({
        where: { dogId: id },
        data: {
          status: dog.fosterEligible ? '임시보호·입양 모집' : '입양 모집',
          adoptDate: '',
          adopter: '',
          recurring: false,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: id,
          status: 'IN_SHELTER',
          notes: '입양 취소 - 보호소 복귀',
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

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Unadopt dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PATCH /api/dogs/:id/foster-eligible  (임시 보호 가능 토글 — 입양팀 이상)
router.patch('/:id/foster-eligible', authenticateToken, checkPermission('foster_eligible_toggle'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { fosterEligible } = req.body;
    if (typeof fosterEligible !== 'boolean') {
      res.status(400).json({ error: 'fosterEligible 값이 필요합니다.' }); return;
    }
    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) { res.status(404).json({ error: '강아지를 찾을 수 없습니다.' }); return; }

    // SHELTER_MANAGER/STAFF는 자신의 보호소만 (fail-closed)
    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' }); return;
    }

    const updated = await prisma.dog.update({
      where: { id },
      data: { fosterEligible },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
      },
    });
    res.json(updated);
  } catch (error) {
    console.error('Foster eligible error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/transfer  (barınak/bölüm transferi)
router.post('/:id/transfer', authenticateToken, checkPermission('cage_transfer'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { newShelterId, newSectionId, newCageId } = req.body;

    if (!newShelterId) {
      res.status(400).json({ error: '이동할 보호소를 선택해주세요.' });
      return;
    }

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    // Shelter-assigned STAFF / SHELTER_MANAGER can only transfer dogs within their own shelter (fail-closed)
    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }
    if (isUnauthorizedShelter(req.user, newShelterId)) {
      res.status(403).json({ error: '다른 보호소로 이송할 권한이 없습니다.' });
      return;
    }

    // Validate new section and cage BEFORE modifying old cage
    if (newSectionId) {
      const section = await prisma.shelterSection.findUnique({
        where: { id: newSectionId },
        select: { id: true, shelterId: true },
      });
      if (!section || section.shelterId !== newShelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 구역입니다.' });
        return;
      }
    }

    if (newCageId) {
      const newCage = await prisma.cage.findUnique({
        where: { id: newCageId },
        include: {
          _count: { select: { dogs: true } },
          section: { select: { shelterId: true } },
        },
      });
      if (!newCage) {
        res.status(404).json({ error: '선택한 케이지를 찾을 수 없습니다.' });
        return;
      }
      if (newCage.section.shelterId !== newShelterId) {
        res.status(400).json({ error: '해당 보호소에 속하지 않은 케이지입니다.' });
        return;
      }
      if (newCage._count.dogs >= newCage.capacity && dog.cageId !== newCageId) {
        res.status(400).json({ error: '선택한 케이지가 가득 찼습니다.' });
        return;
      }
    }

    // Clear old cage — check remaining dogs to set correct status
    if (dog.cageId) {
      const oldCageId = dog.cageId;
      await prisma.dog.update({ where: { id }, data: { cageId: null } });
      const remaining = await prisma.dog.count({ where: { cageId: oldCageId } });
      await prisma.cage.update({
        where: { id: oldCageId },
        data: { status: remaining > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
      });
    }

    // Mark new cage OCCUPIED if provided
    if (newCageId) {
      await prisma.cage.update({
        where: { id: newCageId },
        data: { status: 'OCCUPIED', lastUpdated: new Date() },
      });
    }

    const fromShelter = await prisma.shelter.findUnique({ where: { id: dog.shelterId }, select: { name: true } });
    const toShelter = await prisma.shelter.findUnique({ where: { id: newShelterId }, select: { name: true } });

    await prisma.dog.update({
      where: { id },
      data: {
        shelterId: newShelterId,
        sectionId: newSectionId || null,
        cageId: newCageId || null,
      },
    });

    await prisma.dogStatusLog.create({
      data: {
        id: uuidv4(),
        dogId: id,
        status: dog.status,
        notes: `보호소 이동: ${fromShelter?.name} → ${toShelter?.name}`,
        userId: req.user?.id,
      },
    });

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Transfer dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/deceased  (사망 처리 — SHELTER_MANAGER 이상)
router.post('/:id/deceased', authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER),
  async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reason, notes, deceasedDate } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) { res.status(404).json({ error: '강아지를 찾을 수 없습니다.' }); return; }

    // SHELTER_MANAGER는 자신의 보호소 개만 (fail-closed)
    if (isUnauthorizedShelter(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' }); return;
    }

    const prevCageId = dog.cageId;
    const deathDate = deceasedDate ? new Date(deceasedDate) : new Date();

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'DECEASED',
          cageId: null,
          sectionId: null,
          deceasedDate: deathDate,
        },
      }),
      prisma.dogStatusLog.create({
        data: {
          id: uuidv4(),
          dogId: id,
          status: 'DECEASED',
          notes: reason ? `사망 처리 - ${reason}${notes ? ` / ${notes}` : ''}` : `사망 처리${notes ? ` - ${notes}` : ''}`,
          userId: req.user?.id,
        },
      }),
    ]);

    // 케이지 상태 업데이트 (다른 강아지가 남아있을 수 있음)
    if (prevCageId) {
      const remaining = await prisma.dog.count({ where: { cageId: prevCageId } });
      await prisma.cage.update({
        where: { id: prevCageId },
        data: { status: remaining > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
      });
    }

    // 활성 임시 보호 종료
    await prisma.fosterRecord.updateMany({
      where: { dogId: id, status: 'ACTIVE' },
      data: { status: 'ENDED', endDate: deathDate },
    });

    // 연결된 CARE ADOPT 공개 프로필 자동 비공개 처리
    await prisma.adoptAnimal.updateMany({
      where: { dogId: id },
      data: { status: '비공개' },
    });

    const updatedDog = await prisma.dog.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        section: { select: { id: true, name: true } },
        cage: { select: { id: true, number: true } },
        statusLogs: { orderBy: { createdAt: 'desc' }, include: { user: { select: { id: true, name: true } } } },
      },
    });

    res.json(updatedDog);
  } catch (error) {
    console.error('Deceased dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// ── 병원 · 검사 기록 (Medical Records + Chart Images/PDF) ──

// POST /api/dogs/:id/hospital-records/upload
router.post(
  '/:id/hospital-records/upload',
  authenticateToken,
  checkPermission('hospital_notes'),
  medicalUpload.array('files', 10),
  async (req: AuthRequest, res: Response): Promise<void> => {
    const files = (req.files as Express.Multer.File[]) || [];
    const writtenPaths: string[] = [];
    const cleanupWritten = () => {
      for (const p of writtenPaths) {
        if (fs.existsSync(p)) {
          try { fs.unlinkSync(p); } catch {}
        }
      }
    };
    try {
      const { id } = req.params;
      const dog = await prisma.dog.findUnique({ where: { id }, select: { id: true, shelterId: true } });
      if (!dog) {
        res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
        return;
      }
      if (isUnauthorizedShelter(req.user, dog.shelterId)) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
      if (files.length === 0) {
        res.status(400).json({ error: '업로드할 파일을 선택해 주세요.' });
        return;
      }
      if (!/^[a-zA-Z0-9_-]{1,64}$/.test(dog.id)) {
        res.status(400).json({ error: '잘못된 강아지 ID입니다.' });
        return;
      }
      const dogMedicalDir = path.join(uploadsBaseDir, 'dogs', dog.id, 'medical');
      if (!fs.existsSync(dogMedicalDir)) {
        fs.mkdirSync(dogMedicalDir, { recursive: true });
      }
      const uploaded = files.map((f) => {
        const ext = path.extname(f.originalname).toLowerCase() || '.jpg';
        const filename = `${uuidv4()}${ext}`;
        const destPath = path.join(dogMedicalDir, filename);
        fs.writeFileSync(destPath, f.buffer);
        writtenPaths.push(destPath);
        return {
          url: `/uploads/dogs/${dog.id}/medical/${filename}`,
          name: Buffer.from(f.originalname, 'latin1').toString('utf8'),
          type: f.mimetype === 'application/pdf' ? 'pdf' : 'image',
        };
      });
      res.status(201).json({ files: uploaded });
    } catch (error) {
      cleanupWritten();
      console.error('Medical file upload error:', error);
      res.status(500).json({ error: '파일 업로드에 실패했습니다.' });
    }
  }
);

// POST /api/dogs/:id/hospital-records
router.post(
  '/:id/hospital-records',
  authenticateToken,
  checkPermission('hospital_notes'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      const dog = await prisma.dog.findUnique({ where: { id }, select: { id: true, shelterId: true } });
      if (!dog) {
        res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
        return;
      }
      if (isUnauthorizedShelter(req.user, dog.shelterId)) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
      const {
        recordType,
        hospitalName,
        department,
        doctorName,
        hospitalDate,
        returnDate,
        reason,
        diagnosis,
        treatment,
        notes,
        attachments,
      } = req.body || {};

      const validatedAttachments = validateMedicalAttachments(attachments, id);
      if (!validatedAttachments.valid) {
        res.status(400).json({ error: '허용되지 않는 첨부파일 경로입니다.' });
        return;
      }

      const created = await prisma.hospitalRecord.create({
        data: {
          id: uuidv4(),
          dogId: id,
          recordType: String(recordType || '진료').trim(),
          hospitalName: hospitalName ? String(hospitalName).trim() : null,
          department: department ? String(department).trim() : null,
          doctorName: doctorName ? String(doctorName).trim() : null,
          hospitalDate: hospitalDate ? new Date(hospitalDate) : new Date(),
          returnDate: returnDate ? new Date(returnDate) : null,
          reason: reason ? String(reason).trim() : null,
          diagnosis: diagnosis ? String(diagnosis).trim() : null,
          treatment: treatment ? String(treatment).trim() : null,
          notes: notes ? String(notes).trim() : null,
          attachments: JSON.stringify(validatedAttachments.attachments),
        } as any,
      });

      res.status(201).json({ record: created });
    } catch (error) {
      console.error('Create hospital record error:', error);
      res.status(500).json({ error: '진료 기록 저장에 실패했습니다.' });
    }
  }
);

// PUT /api/dogs/:id/hospital-records/:recordId
router.put(
  '/:id/hospital-records/:recordId',
  authenticateToken,
  checkPermission('hospital_notes'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id, recordId } = req.params;
      const existing = await prisma.hospitalRecord.findFirst({
        where: { id: recordId, dogId: id },
        include: { dog: { select: { shelterId: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: '기록을 찾을 수 없습니다.' });
        return;
      }
      if (isUnauthorizedShelter(req.user, existing.dog.shelterId)) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }

      const {
        recordType,
        hospitalName,
        department,
        doctorName,
        hospitalDate,
        returnDate,
        reason,
        diagnosis,
        treatment,
        notes,
        attachments,
      } = req.body || {};

      let validatedAttachmentsJson: string | undefined;
      if (attachments !== undefined) {
        const existingLegacyUrls = new Set<string>();
        try {
          const prev = JSON.parse((existing as any).attachments || '[]');
          if (Array.isArray(prev)) {
            for (const att of prev) {
              const rawUrl = typeof att === 'string' ? att : att?.url;
              if (typeof rawUrl === 'string' && rawUrl.startsWith('/uploads/medical/')) {
                existingLegacyUrls.add(path.posix.normalize(rawUrl.trim().replace(/\\/g, '/')));
              }
            }
          }
        } catch {
          // ignore malformed legacy JSON
        }
        const validated = validateMedicalAttachments(attachments, id, existingLegacyUrls);
        if (!validated.valid) {
          res.status(400).json({ error: '허용되지 않는 첨부파일 경로입니다.' });
          return;
        }
        validatedAttachmentsJson = JSON.stringify(validated.attachments);
      }

      const updated = await prisma.hospitalRecord.update({
        where: { id: recordId },
        data: {
          ...(recordType !== undefined && { recordType: String(recordType).trim() }),
          ...(hospitalName !== undefined && { hospitalName: hospitalName ? String(hospitalName).trim() : null }),
          ...(department !== undefined && { department: department ? String(department).trim() : null }),
          ...(doctorName !== undefined && { doctorName: doctorName ? String(doctorName).trim() : null }),
          ...(hospitalDate !== undefined && { hospitalDate: hospitalDate ? new Date(hospitalDate) : existing.hospitalDate }),
          ...(returnDate !== undefined && { returnDate: returnDate ? new Date(returnDate) : null }),
          ...(reason !== undefined && { reason: reason ? String(reason).trim() : null }),
          ...(diagnosis !== undefined && { diagnosis: diagnosis ? String(diagnosis).trim() : null }),
          ...(treatment !== undefined && { treatment: treatment ? String(treatment).trim() : null }),
          ...(notes !== undefined && { notes: notes ? String(notes).trim() : null }),
          ...(validatedAttachmentsJson !== undefined && { attachments: validatedAttachmentsJson }),
        } as any,
      });

      res.json({ record: updated });
    } catch (error) {
      console.error('Update hospital record error:', error);
      res.status(500).json({ error: '진료 기록 수정에 실패했습니다.' });
    }
  }
);

// DELETE /api/dogs/:id/hospital-records/:recordId
router.delete(
  '/:id/hospital-records/:recordId',
  authenticateToken,
  checkPermission('hospital_notes'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id, recordId } = req.params;
      const existing = await prisma.hospitalRecord.findFirst({
        where: { id: recordId, dogId: id },
        include: { dog: { select: { shelterId: true } } },
      });
      if (!existing) {
        res.status(404).json({ error: '기록을 찾을 수 없습니다.' });
        return;
      }
      if (isUnauthorizedShelter(req.user, existing.dog.shelterId)) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
      await prisma.hospitalRecord.delete({ where: { id: recordId } });
      try {
        const attachments = JSON.parse((existing as any).attachments || '[]');
        if (Array.isArray(attachments)) {
          const dogMedicalDir = path.join(uploadsBaseDir, 'dogs', id, 'medical');
          const realUploadsBase = fs.realpathSync(uploadsBaseDir);
          for (const att of attachments) {
            const rawUrl = typeof att === 'string' ? att : att?.url;
            if (typeof rawUrl !== 'string') continue;
            let targetDir: string | null = null;
            if (rawUrl.startsWith('/uploads/medical/')) {
              const otherRefCount = await (prisma.hospitalRecord as any).count({
                where: {
                  id: { not: recordId },
                  attachments: { contains: rawUrl },
                },
              });
              if (otherRefCount > 0) continue;
              targetDir = medicalUploadsDir;
            } else if (rawUrl.startsWith(`/uploads/dogs/${id}/medical/`)) {
              targetDir = dogMedicalDir;
            }
            if (targetDir && fs.existsSync(targetDir)) {
              const safeFilename = path.basename(rawUrl);
              const filePath = path.join(targetDir, safeFilename);
              if (fs.existsSync(filePath)) {
                const realFile = fs.realpathSync(filePath);
                const realTargetDir = fs.realpathSync(targetDir);
                if (
                  realFile.startsWith(realUploadsBase + path.sep) &&
                  realFile.startsWith(realTargetDir + path.sep)
                ) {
                  try { fs.unlinkSync(realFile); } catch {}
                }
              }
            }
          }
        }
      } catch {
        // ignore malformed attachments JSON
      }
      res.json({ success: true });
    } catch (error) {
      console.error('Delete hospital record error:', error);
      res.status(500).json({ error: '진료 기록 삭제에 실패했습니다.' });
    }
  }
);

export default router;

