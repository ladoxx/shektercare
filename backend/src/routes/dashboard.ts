import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/dashboard/stats
router.get('/stats', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, shelterId } = req.user!;
    const isScopedRole = (role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF) && !!shelterId;

    const dogFilter = isScopedRole ? { shelterId } : {};
    const shelterFilter = isScopedRole ? { id: shelterId, isActive: true } : { isActive: true };

    const [
      totalShelters,
      totalDogs,
      hospitalDogs,
      adoptedDogs,
      recentDogs,
      recentLogs,
      shelters,
    ] = await Promise.all([
      prisma.shelter.count({ where: shelterFilter }),
      prisma.dog.count({ where: dogFilter }),
      prisma.dog.count({ where: { ...dogFilter, isHospital: true } }),
      prisma.dog.count({ where: { ...dogFilter, adopted: true } }),
      prisma.dog.findMany({
        where: dogFilter,
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          shelter: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          cage: { select: { id: true, number: true } },
          statusLogs: {
            orderBy: { createdAt: 'asc' },
            take: 1,
            include: { user: { select: { id: true, name: true } } },
          },
        },
      }),
      prisma.dogStatusLog.findMany({
        where: isScopedRole ? { dog: { shelterId } } : {},
        orderBy: { createdAt: 'desc' },
        take: 15,
        include: {
          dog: { select: { id: true, name: true } },
          user: { select: { id: true, name: true } },
        },
      }),
      prisma.shelter.findMany({
        where: shelterFilter,
        include: {
          _count: { select: { dogs: true, sections: true } },
          sections: {
            include: {
              cages: { select: { status: true } },
            },
          },
        },
      }),
    ]);

    // Compute cage stats from the already-fetched shelters (respects shelter filter)
    const allCages = shelters.flatMap(s => s.sections.flatMap(sec => sec.cages));
    const emptyCages = allCages.filter(c => c.status === 'EMPTY').length;
    const occupiedCages = allCages.filter(c => c.status === 'OCCUPIED').length;

    const shelterSummary = shelters.map(shelter => {
      const cages = shelter.sections.flatMap(s => s.cages);
      const occupied = cages.filter(c => c.status === 'OCCUPIED').length;
      const empty = cages.filter(c => c.status === 'EMPTY').length;
      const total = cages.length;

      return {
        id: shelter.id,
        name: shelter.name,
        totalDogs: shelter._count.dogs,
        totalSections: shelter._count.sections,
        totalCages: total,
        occupiedCages: occupied,
        emptyCages: empty,
        occupancyRate: total > 0 ? Math.round((occupied / total) * 100) : 0,
      };
    });

    res.json({
      totalShelters,
      totalDogs,
      hospitalDogs,
      emptyCages,
      occupiedCages,
      adoptedDogs,
      recentDogs,
      recentLogs,
      shelterSummary,
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
