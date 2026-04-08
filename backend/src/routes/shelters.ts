import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/shelters/public - 공개 (자원봉사 폼용)
router.get('/public', async (_req, res: Response): Promise<void> => {
  try {
    const shelters = await prisma.shelter.findMany({
      where: { isActive: true },
      select: { id: true, name: true, address: true },
      orderBy: { name: 'asc' },
    });
    res.json({ shelters });
  } catch (error) {
    res.status(500).json({ error: '조회 중 오류가 발생했습니다.' });
  }
});

// GET /api/shelters
router.get('/', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, shelterId } = req.user!;
    let whereClause: any = {};

    if ((role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF) && shelterId) {
      whereClause = { id: shelterId };
    }

    const shelters = await prisma.shelter.findMany({
      where: whereClause,
      include: {
        manager: {
          select: { id: true, name: true, email: true },
        },
        sections: {
          include: {
            _count: { select: { cages: true } },
          },
        },
        _count: {
          select: { dogs: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json(shelters);
  } catch (error) {
    console.error('Get shelters error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/shelters
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { name, address, description, managerId } = req.body;

    if (!name) {
      res.status(400).json({ error: '보호소 이름은 필수입니다.' });
      return;
    }

    const shelter = await prisma.shelter.create({
      data: {
        id: uuidv4(),
        name,
        address,
        description,
        managerId,
      },
      include: {
        manager: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    res.status(201).json(shelter);
  } catch (error) {
    console.error('Create shelter error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/shelters/:id
router.get('/:id', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { role, shelterId: userShelterId } = req.user!;

    // STAFF and SHELTER_MANAGER can only access their own shelter
    if ((role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF) && userShelterId && userShelterId !== id) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    const shelter = await prisma.shelter.findUnique({
      where: { id },
      include: {
        manager: {
          select: { id: true, name: true, email: true },
        },
        sections: {
          orderBy: { order: 'asc' },
          include: {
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
        },
        _count: {
          select: { dogs: true },
        },
      },
    });

    if (!shelter) {
      res.status(404).json({ error: '보호소를 찾을 수 없습니다.' });
      return;
    }

    res.json(shelter);
  } catch (error) {
    console.error('Get shelter error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/shelters/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { name, address, description, managerId, isActive } = req.body;

    const shelter = await prisma.shelter.update({
      where: { id },
      data: {
        name,
        address,
        description,
        managerId,
        isActive,
      },
      include: {
        manager: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    res.json(shelter);
  } catch (error) {
    console.error('Update shelter error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/shelters/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    await prisma.shelter.delete({ where: { id } });

    res.json({ message: '보호소가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete shelter error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
