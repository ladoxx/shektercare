import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { authenticateToken } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';
import { ROLE_DEFAULT_PERMISSIONS } from '../constants/permissions.js';

const router = Router();
const prisma = new PrismaClient();

async function hasAdoptPortalView(userId: string, role: string): Promise<boolean> {
  if (role === UserRole.SUPER_ADMIN) return true;
  try {
    let roleDefaults: Record<string, boolean> = { ...(ROLE_DEFAULT_PERMISSIONS[role] || {}) };
    const record = await prisma.websiteContent.findFirst({ where: { section: 'role_permissions' } });
    if (record?.content) {
      const parsed = JSON.parse(record.content as string);
      if (parsed && parsed[role]) {
        roleDefaults = { ...roleDefaults, ...parsed[role] };
      }
    }
    const override = await prisma.userPermission.findUnique({
      where: { userId_permissionKey: { userId, permissionKey: 'adopt_portal_view' } },
    });
    if (override) return override.value === true;
    return roleDefaults.adopt_portal_view === true;
  } catch {
    return false;
  }
}

// GET /api/dashboard/stats
router.get('/stats', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { role, shelterId } = req.user!;
    const isScopedRole = role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;
    const scopedShelterId = isScopedRole ? (shelterId || '__NONE__') : undefined;

    const activeDogWhere = { status: { not: 'DECEASED' } };
    const dogFilter = isScopedRole ? { ...activeDogWhere, shelterId: scopedShelterId } : activeDogWhere;
    const shelterFilter = isScopedRole ? { id: scopedShelterId, isActive: true } : { isActive: true };

    const [
      totalShelters,
      totalDogs,
      inShelterDogs,
      hospitalDogs,
      fosterDogs,
      adoptedDogs,
      recentDogs,
      recentLogs,
      shelters,
    ] = await Promise.all([
      prisma.shelter.count({ where: shelterFilter }),
      prisma.dog.count({ where: dogFilter }),
      prisma.dog.count({ where: { ...dogFilter, status: 'IN_SHELTER' } }),
      prisma.dog.count({ where: { ...dogFilter, status: 'HOSPITAL' } }),
      prisma.dog.count({ where: { ...dogFilter, status: 'FOSTER' } }),
      prisma.dog.count({ where: { ...dogFilter, status: 'ADOPTED' } }),
      prisma.dog.findMany({
        where: dogFilter,
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          shelter: { select: { id: true, name: true } },
          statusLogs: {
            orderBy: { createdAt: 'asc' },
            take: 1,
            include: { user: { select: { id: true, name: true } } },
          },
        },
      }),
      prisma.dogStatusLog.findMany({
        where: isScopedRole ? { dog: { shelterId: scopedShelterId } } : {},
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
          dogs: {
            where: { status: { not: 'DECEASED' } },
            select: { status: true },
          },
        },
      }),
    ]);

    const shelterSummary = shelters.map(shelter => {
      const total = shelter.dogs.length;
      const inShelter = shelter.dogs.filter(d => d.status === 'IN_SHELTER').length;
      const hospital = shelter.dogs.filter(d => d.status === 'HOSPITAL').length;
      const foster = shelter.dogs.filter(d => d.status === 'FOSTER').length;
      const adopted = shelter.dogs.filter(d => d.status === 'ADOPTED').length;

      return {
        id: shelter.id,
        name: shelter.name,
        totalDogs: total,
        inShelterDogs: inShelter,
        hospitalDogs: hospital,
        fosterDogs: foster,
        adoptedDogs: adopted,
      };
    });

    const canViewAdoptPortal = await hasAdoptPortalView(req.user!.id, role);
    let adoptPortal: { pendingApplications: number; dueTasks: number; activeAnimals: number } | undefined;
    if (canViewAdoptPortal) {
      const todayIso = new Date().toISOString().slice(0, 10);
      const [pendingApplications, dueAdoptTasks, activeAdoptAnimals] = await Promise.all([
        prisma.adoptApplication.count({ where: { status: '신규 접수' } }),
        prisma.adoptTask.count({ where: { done: false, date: { lte: todayIso } } }),
        prisma.adoptAnimal.count({ where: { status: { notIn: ['비공개', '입양 완료'] } } }),
      ]);
      adoptPortal = {
        pendingApplications,
        dueTasks: dueAdoptTasks,
        activeAnimals: activeAdoptAnimals,
      };
    }

    res.json({
      totalShelters,
      totalDogs,
      inShelterDogs,
      hospitalDogs,
      fosterDogs,
      adoptedDogs,
      recentDogs,
      recentLogs,
      shelterSummary,
      ...(adoptPortal ? { adoptPortal } : {}),
    });
  } catch (error) {
    console.error('Dashboard stats error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
