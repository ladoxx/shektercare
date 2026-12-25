import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission, hasShelterAccess, getScopedShelterId } from '../middleware/auth.js';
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
    const scopedShelterId = getScopedShelterId(req.user);
    const whereClause: any = scopedShelterId ? { id: scopedShelterId } : {};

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

    const normalizedManagerId = typeof managerId === 'string' && managerId.trim() ? managerId.trim() : null;

    const shelter = await prisma.shelter.create({
      data: {
        id: uuidv4(),
        name,
        address,
        description,
        managerId: normalizedManagerId,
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

    // STAFF and SHELTER_MANAGER can only access their own shelter (fail-closed)
    if (!hasShelterAccess(req.user, id)) {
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

    const normalizedManagerId =
      managerId === undefined
        ? undefined
        : typeof managerId === 'string' && managerId.trim()
        ? managerId.trim()
        : null;

    const shelter = await prisma.shelter.update({
      where: { id },
      data: {
        name,
        address,
        description,
        managerId: normalizedManagerId,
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

// GET /api/shelters/:id/medications — 보호소 정기 투약·예방 일정 조회
router.get('/:id/medications', authenticateToken, checkPermission('cage_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    if (!hasShelterAccess(req.user, id)) {
      res.status(403).json({ error: '권한이 없습니다.' });
      return;
    }

    const sectionKey = `shelter_medications_${id}`;
    const record = await prisma.websiteContent.findFirst({ where: { section: sectionKey } });
    let items: any[] = [];
    if (record?.content) {
      try {
        const parsed = JSON.parse(record.content);
        if (Array.isArray(parsed)) items = parsed;
      } catch {}
    }

    res.json({ medications: items });
  } catch (error) {
    console.error('Get shelter medications error:', error);
    res.status(500).json({ error: '투약 일정을 불러오지 못했습니다.' });
  }
});

// PUT /api/shelters/:id/medications — 보호소 정기 투약·예방 일정 저장 (권한 관리: shelter_medication_manage)
router.put(
  '/:id/medications',
  authenticateToken,
  checkPermission('shelter_medication_manage'),
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const { id } = req.params;
      if (!hasShelterAccess(req.user, id)) {
        res.status(403).json({ error: '해당 보호소의 투약 일정을 수정할 권한이 없습니다.' });
        return;
      }
      const shelter = await prisma.shelter.findUnique({ where: { id }, select: { id: true, name: true } });
      if (!shelter) {
        res.status(404).json({ error: '보호소를 찾을 수 없습니다.' });
        return;
      }

      const rawItems = Array.isArray(req.body?.medications) ? req.body.medications : [];
      const sanitized = rawItems
        .slice(0, 50)
        .map((m: any) => ({
          id: typeof m?.id === 'string' && m.id.trim() ? m.id.trim().slice(0, 64) : uuidv4(),
          name: String(m?.name || '').trim().slice(0, 100),
          cycle: m?.cycle === 'YEARLY' ? 'YEARLY' : 'MONTHLY',
          nextDate: /^\d{4}-\d{2}-\d{2}$/.test(String(m?.nextDate || '')) ? String(m.nextDate) : '',
          lastGivenDate: /^\d{4}-\d{2}-\d{2}$/.test(String(m?.lastGivenDate || '')) ? String(m.lastGivenDate) : '',
          dosageNote: String(m?.dosageNote || '').trim().slice(0, 200),
        }))
        .filter((m: any) => m.name && m.nextDate);

      const sectionKey = `shelter_medications_${id}`;
      const existing = await prisma.websiteContent.findFirst({ where: { section: sectionKey } });
      if (existing) {
        await prisma.websiteContent.update({
          where: { id: existing.id },
          data: { content: JSON.stringify(sanitized), isVisible: false },
        });
      } else {
        await prisma.websiteContent.create({
          data: {
            id: uuidv4(),
            section: sectionKey,
            title: `${shelter.name} 투약 일정`,
            content: JSON.stringify(sanitized),
            isVisible: false,
            order: 0,
          },
        });
      }

      res.json({ medications: sanitized });
    } catch (error) {
      console.error('Save shelter medications error:', error);
      res.status(500).json({ error: '투약 일정 저장에 실패했습니다.' });
    }
  }
);

// DELETE /api/shelters/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const [dogCount, volunteerCount, userCount] = await Promise.all([
      prisma.dog.count({ where: { shelterId: id } }),
      prisma.volunteerApplication.count({ where: { shelterId: id } }),
      prisma.user.count({ where: { shelterId: id } }),
    ]);

    if (dogCount > 0 || volunteerCount > 0 || userCount > 0) {
      res.status(400).json({ error: '보호소에 등록된 강아지 또는 신청 기록이 있어 삭제할 수 없습니다.' });
      return;
    }

    await prisma.shelter.delete({ where: { id } });

    res.json({ message: '보호소가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete shelter error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
