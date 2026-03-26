import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/cages?sectionId=xxx
router.get('/', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { sectionId } = req.query;

    const cages = await prisma.cage.findMany({
      where: sectionId ? { sectionId: sectionId as string } : {},
      orderBy: { number: 'asc' },
      include: {
        section: { select: { id: true, name: true, shelterId: true } },
        dog: {
          select: {
            id: true,
            name: true,
            photo: true,
            breed: true,
            status: true,
            age: true,
            gender: true,
            color: true,
          },
        },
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
    const { sectionId, number, status, notes } = req.body;

    if (!sectionId || !number) {
      res.status(400).json({ error: '구역 ID와 케이지 번호는 필수입니다.' });
      return;
    }

    const cage = await prisma.cage.create({
      data: {
        id: uuidv4(),
        sectionId,
        number: parseInt(number),
        status: status || 'EMPTY',
        notes,
      },
      include: {
        section: { select: { id: true, name: true } },
        dog: true,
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
        dog: {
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

    res.json(cage);
  } catch (error) {
    console.error('Get cage error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/cages/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { status, notes } = req.body;

    const cage = await prisma.cage.update({
      where: { id },
      data: {
        status,
        notes,
        lastUpdated: new Date(),
      },
      include: {
        section: { select: { id: true, name: true } },
        dog: true,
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

    const cage = await prisma.cage.findUnique({ where: { id }, include: { dog: true } });
    if (cage?.dog) {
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

    const cage = await prisma.cage.findUnique({ where: { id }, include: { dog: true } });
    if (!cage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }
    if (cage.dog) {
      res.status(400).json({ error: '이미 강아지가 있는 케이지입니다.' });
      return;
    }

    const dog = await prisma.dog.findUnique({ where: { id: dogId } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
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
        dog: true,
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

    const cage = await prisma.cage.findUnique({ where: { id }, include: { dog: true } });
    if (!cage) {
      res.status(404).json({ error: '케이지를 찾을 수 없습니다.' });
      return;
    }
    if (!cage.dog) {
      res.status(400).json({ error: '케이지에 강아지가 없습니다.' });
      return;
    }

    await prisma.$transaction([
      prisma.dog.update({
        where: { id: cage.dog.id },
        data: { cageId: null },
      }),
      prisma.cage.update({
        where: { id },
        data: { status: 'EMPTY', lastUpdated: new Date() },
      }),
    ]);

    const updatedCage = await prisma.cage.findUnique({
      where: { id },
      include: {
        section: { select: { id: true, name: true } },
        dog: true,
      },
    });

    res.json(updatedCage);
  } catch (error) {
    console.error('Remove dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
