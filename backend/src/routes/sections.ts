import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/sections?shelterId=xxx
router.get('/', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId } = req.query;

    const sections = await prisma.shelterSection.findMany({
      where: shelterId ? { shelterId: shelterId as string } : {},
      orderBy: { order: 'asc' },
      include: {
        shelter: { select: { id: true, name: true } },
        _count: { select: { cages: true, dogs: true } },
      },
    });

    res.json(sections);
  } catch (error) {
    console.error('Get sections error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/sections
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, name, description, order } = req.body;

    if (!shelterId || !name) {
      res.status(400).json({ error: '보호소 ID와 구역 이름은 필수입니다.' });
      return;
    }

    const section = await prisma.shelterSection.create({
      data: {
        id: uuidv4(),
        shelterId,
        name,
        description,
        order: order || 0,
      },
      include: {
        shelter: { select: { id: true, name: true } },
        _count: { select: { cages: true } },
      },
    });

    res.status(201).json(section);
  } catch (error) {
    console.error('Create section error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/sections/:id
router.get('/:id', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const section = await prisma.shelterSection.findUnique({
      where: { id },
      include: {
        shelter: { select: { id: true, name: true } },
        cages: {
          orderBy: { number: 'asc' },
          include: {
            dogs: {
              select: {
                id: true,
                name: true,
                photo: true,
                breed: true,
                status: true,
                age: true,
                gender: true,
              },
            },
          },
        },
        _count: { select: { cages: true, dogs: true } },
      },
    });

    if (!section) {
      res.status(404).json({ error: '구역을 찾을 수 없습니다.' });
      return;
    }

    res.json(section);
  } catch (error) {
    console.error('Get section error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/sections/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, description, order } = req.body;

    const section = await prisma.shelterSection.update({
      where: { id },
      data: { name, description, order },
      include: {
        shelter: { select: { id: true, name: true } },
        _count: { select: { cages: true } },
      },
    });

    res.json(section);
  } catch (error) {
    console.error('Update section error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/sections/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    await prisma.shelterSection.delete({ where: { id } });
    res.json({ message: '구역이 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete section error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
