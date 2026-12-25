import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission, isShelterScopedRole, hasShelterAccess, getScopedShelterId } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

const DOG_SELECT = {
  id: true,
  name: true,
  photo: true,
  breed: true,
  status: true,
  age: true,
  gender: true,
  color: true,
};

// GET /api/cages?sectionId=xxx
router.get('/', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sectionId } = req.query;
    const where: any = {};
    if (sectionId) where.sectionId = sectionId as string;
    if (isShelterScopedRole(req.user?.role)) {
      where.section = { shelterId: getScopedShelterId(req.user) };
    }

    const cages = await prisma.cage.findMany({
      where,
      orderBy: { number: 'asc' },
      include: {
        section: { select: { id: true, name: true, shelterId: true } },
        dogs: { select: DOG_SELECT },
      },
    });

    res.json(cages);
  } catch (error) {
    console.error('Get cages error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/cages
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sectionId, number, status, notes, capacity } = req.body;

    if (!sectionId || number === undefined || number === null || number === '') {
      res.status(400).json({ error: '구역 ID와 케이지 번호는 필수입니다.' });
      return;
    }

    const parsedNumber = parseInt(String(number), 10);
    if (!Number.isInteger(parsedNumber) || parsedNumber <= 0 || String(parsedNumber) !== String(number).trim()) {
      res.status(400).json({ error: '케이지 번호는 1 이상의 정수여야 합니다.' });
      return;
    }

    const targetSection = await prisma.shelterSection.findUnique({
      where: { id: sectionId },
      select: { id: true, shelterId: true },
    });
    if (!targetSection) {
      res.status(404).json({ error: '구역을 찾을 수 없습니다.' });
      return;
    }
    if (!hasShelterAccess(req.user, targetSection.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    const cage = await prisma.cage.create({
      data: {
        id: uuidv4(),
        sectionId,
        number: parsedNumber,
        status: status || 'EMPTY',
        notes,
        capacity: capacity && [1, 2].includes(Number(capacity)) ? Number(capacity) : 1,
      },
      include: {
        section: { select: { id: true, name: true } },
        dogs: true,
      },
    });

    res.status(201).json(cage);
  } catch (error) {
    console.error('Create cage error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/cages/:id
router.get('/:id', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const cage = await prisma.cage.findUnique({
      where: { id },
      include: {
        section: {
          include: {
            shelter: { select: { id: true, name: true } },
          },
        },
        dogs: {
          include: {
            statusLogs: {
              orderBy: { createdAt: 'desc' },
              take: 5,
            },
          },
        },
      },
    });

    if (!cage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }

    if (!hasShelterAccess(req.user, cage.section?.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    res.json(cage);
  } catch (error) {
    console.error('Get cage error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/cages/:id
router.put('/:id', authenticateToken, checkPermission('cage_status_change'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, notes, capacity } = req.body;

    const existingCage = await prisma.cage.findUnique({
      where: { id },
      include: { section: { select: { shelterId: true } } },
    });
    if (!existingCage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }
    if (!hasShelterAccess(req.user, existingCage.section?.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    // Kapasite düşürülmek isteniyorsa mevcut köpek sayısını kontrol et
    if (capacity !== undefined) {
      const newCapacity = Number(capacity);
      if (![1, 2].includes(newCapacity)) {
        res.status(400).json({ error: '케이지 정원은 1 또는 2만 가능합니다.' });
        return;
      }
      const dogCount = await prisma.dog.count({ where: { cageId: id } });
      if (dogCount > newCapacity) {
        res.status(400).json({ error: `케이지에 강아지가 ${dogCount}마리 있어 정원을 ${newCapacity}로 줄일 수 없습니다.` });
        return;
      }
    }

    const updateData: any = { lastUpdated: new Date() };
    if (status !== undefined) updateData.status = status;
    if (notes !== undefined) updateData.notes = notes;
    if (capacity !== undefined) updateData.capacity = Number(capacity);

    const cage = await prisma.cage.update({
      where: { id },
      data: updateData,
      include: {
        section: { select: { id: true, name: true } },
        dogs: true,
      },
    });

    res.json(cage);
  } catch (error) {
    console.error('Update cage error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/cages/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dogCount = await prisma.dog.count({ where: { cageId: id } });
    if (dogCount > 0) {
      res.status(400).json({ error: '케이지에 강아지가 있습니다. 먼저 강아지를 이동시키세요.' });
      return;
    }

    await prisma.cage.delete({ where: { id } });
    res.json({ message: '케이지가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete cage error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/cages/:id/assign
router.post('/:id/assign', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { dogId } = req.body;

    if (!dogId) {
      res.status(400).json({ error: '강아지 ID가 필요합니다.' });
      return;
    }

    const cage = await prisma.cage.findUnique({
      where: { id },
      include: {
        dogs: true,
        section: { select: { id: true, shelterId: true } },
      },
    });
    if (!cage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }
    if (!hasShelterAccess(req.user, cage.section?.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }
    if (cage.dogs.length >= cage.capacity) {
      res.status(400).json({ error: `케이지 정원이 가득 찼습니다 (최대 ${cage.capacity}마리).` });
      return;
    }

    const dog = await prisma.dog.findUnique({ where: { id: dogId } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }
    if (!hasShelterAccess(req.user, dog.shelterId)) {
      res.status(403).json({ error: '해당 보호소의 강아지에 접근할 권한이 없습니다.' });
      return;
    }
    if (dog.cageId) {
      res.status(400).json({ error: '이미 케이지에 배정된 강아지입니다.' });
      return;
    }

    const section = await prisma.shelterSection.findUnique({ where: { id: cage.sectionId } });

    await prisma.$transaction([
      prisma.dog.update({
        where: { id: dogId },
        data: {
          cageId: id,
          sectionId: cage.sectionId,
          shelterId: section?.shelterId || dog.shelterId,
        },
      }),
      prisma.cage.update({
        where: { id },
        data: { status: 'OCCUPIED', lastUpdated: new Date() },
      }),
    ]);

    const updatedCage = await prisma.cage.findUnique({
      where: { id },
      include: {
        section: { select: { id: true, name: true } },
        dogs: { select: DOG_SELECT },
      },
    });

    res.json(updatedCage);
  } catch (error) {
    console.error('Assign dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/cages/:id/remove
router.post('/:id/remove', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { dogId } = req.body;

    const cage = await prisma.cage.findUnique({
      where: { id },
      include: {
        dogs: true,
        section: { select: { id: true, shelterId: true } },
      },
    });
    if (!cage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }
    if (!hasShelterAccess(req.user, cage.section?.shelterId)) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }
    if (cage.dogs.length === 0) {
      res.status(400).json({ error: '케이지에 강아지가 없습니다.' });
      return;
    }

    // dogId belirtilmişse o köpeği, yoksa tek köpeği çıkar
    const targetDogId = dogId || cage.dogs[0].id;
    const targetDog = cage.dogs.find(d => d.id === targetDogId);
    if (!targetDog) {
      res.status(400).json({ error: '해당 강아지가 이 케이지에 없습니다.' });
      return;
    }

    await prisma.dog.update({
      where: { id: targetDogId },
      data: { cageId: null },
    });

    // Kafeste kalan köpek sayısına göre status güncelle
    const remaining = await prisma.dog.count({ where: { cageId: id } });
    await prisma.cage.update({
      where: { id },
      data: { status: remaining > 0 ? 'OCCUPIED' : 'EMPTY', lastUpdated: new Date() },
    });

    const updatedCage = await prisma.cage.findUnique({
      where: { id },
      include: {
        section: { select: { id: true, name: true } },
        dogs: { select: DOG_SELECT },
      },
    });

    res.json(updatedCage);
  } catch (error) {
    console.error('Remove dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
