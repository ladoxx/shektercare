import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/dogs
router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, sectionId, status, search, page = '1', limit = '50', fosterEligible } = req.query;
    const skip = (parseInt(page as string) - 1) * parseInt(limit as string);

    const where: any = {};
    if (shelterId) where.shelterId = shelterId as string;
    if (sectionId) where.sectionId = sectionId as string;
    if (status) where.status = status as string;
    if (search) {
      where.OR = [
        { name: { contains: search as string } },
        { breed: { contains: search as string } },
        { registrationNumber: { contains: search as string } },
      ];
    }
    if (fosterEligible === 'true') where.fosterEligible = true;

    // SHELTER_MANAGER can only see their shelter's dogs
    if (req.user?.role === UserRole.SHELTER_MANAGER && req.user.shelterId) {
      where.shelterId = req.user.shelterId;
    }

    const [dogs, total] = await Promise.all([
      prisma.dog.findMany({
        where,
        skip,
        take: parseInt(limit as string),
        orderBy: { createdAt: 'desc' },
        include: {
          shelter: { select: { id: true, name: true } },
          section: { select: { id: true, name: true } },
          cage: { select: { id: true, number: true } },
        },
      }),
      prisma.dog.count({ where }),
    ]);

    res.json({ dogs, total, page: parseInt(page as string), limit: parseInt(limit as string) });
  } catch (error) {
    console.error('Get dogs error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs
router.post('/', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const {
      name, photo, registrationNumber, breed, gender, age, weight, color,
      character, healthStatus, vaccineStatus, neutered, arrivalDate,
      shelterId, sectionId, cageId, status, specialCare, notes,
    } = req.body;

    if (!name || !shelterId) {
      res.status(400).json({ error: '이름과 보호소는 필수입니다.' });
      return;
    }

    const dogData: any = {
      id: uuidv4(),
      name,
      photo,
      registrationNumber,
      breed,
      gender: gender || 'MALE',
      age: age ? parseInt(age) : null,
      weight: weight ? parseFloat(weight) : null,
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

    if (cageId) {
      const cage = await prisma.cage.findUnique({ where: { id: cageId }, include: { dog: true } });
      if (cage && !cage.dog) {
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

    res.status(201).json(dog);
  } catch (error) {
    console.error('Create dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/dogs/hospital/list - 현재 병원 입원 중인 강아지 목록
router.get('/hospital/list', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId: filterShelterId } = req.query;
    const where: any = { status: 'HOSPITAL' };

    if (req.user?.role === 'SHELTER_MANAGER' && req.user?.shelterId) {
      where.shelterId = req.user.shelterId;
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
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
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

    // SHELTER_MANAGER는 자신의 보호소 강아지만 조회 가능
    if (req.user?.role === UserRole.SHELTER_MANAGER && dog.shelterId !== req.user.shelterId) {
      res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
      return;
    }

    res.json(dog);
  } catch (error) {
    console.error('Get dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// PUT /api/dogs/:id
router.put('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      name, photo, registrationNumber, breed, gender, age, weight, color,
      character, healthStatus, vaccineStatus, neutered, arrivalDate,
      shelterId, sectionId, specialCare, fosterEligible, notes,
    } = req.body;

    // SHELTER_MANAGER는 자신의 보호소 강아지만 수정 가능
    if (req.user?.role === UserRole.SHELTER_MANAGER) {
      const existing = await prisma.dog.findUnique({ where: { id }, select: { shelterId: true } });
      if (!existing || existing.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
    }

    const dog = await prisma.dog.update({
      where: { id },
      data: {
        name,
        photo,
        registrationNumber,
        breed,
        gender,
        age: age ? parseInt(age) : undefined,
        weight: weight ? parseFloat(weight) : undefined,
        color,
        character,
        healthStatus,
        vaccineStatus,
        neutered,
        arrivalDate: arrivalDate ? new Date(arrivalDate) : undefined,
        shelterId,
        sectionId,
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

    res.json(dog);
  } catch (error) {
    console.error('Update dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// DELETE /api/dogs/:id
router.delete('/:id', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (dog.cageId) {
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: 'EMPTY', lastUpdated: new Date() },
      });
    }

    await prisma.dog.delete({ where: { id } });
    res.json({ message: '강아지 정보가 삭제되었습니다.' });
  } catch (error) {
    console.error('Delete dog error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs/:id/hospital
router.post('/:id/hospital', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reason, notes, hospitalName, department } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    if (req.user?.role === UserRole.SHELTER_MANAGER && dog.shelterId !== req.user.shelterId) {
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
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: 'HOSPITAL', lastUpdated: new Date() },
      });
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
router.post('/:id/return', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { notes } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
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
      updates.push(
        prisma.hospitalRecord.update({
          where: { id: latestHospitalRecord.id },
          data: { returnDate, notes },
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
router.get('/:id/logs', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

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
router.post('/:id/adopt', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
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

    const adoptionDate = new Date();

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'ADOPTED',
          adopted: true,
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
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: 'EMPTY', lastUpdated: new Date() },
      });
    }

    // 임시 보호 중이었다면 foster 기록 종료
    await prisma.fosterRecord.updateMany({
      where: { dogId: id, status: 'ACTIVE' },
      data: { status: 'ENDED', endDate: new Date() },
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
router.post('/:id/unadopt', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) {
      res.status(404).json({ error: '강아지를 찾을 수 없습니다.' });
      return;
    }

    await prisma.$transaction([
      prisma.dog.update({
        where: { id },
        data: {
          status: 'IN_SHELTER',
          adopted: false,
          adoptionDate: null,
          cageId: null,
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

// POST /api/dogs/:id/transfer  (barınak/bölüm transferi)
router.post('/:id/transfer', authenticateToken, requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER, UserRole.ADOPTION_TEAM), async (req: AuthRequest, res: Response): Promise<void> => {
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

    // Clear old cage
    if (dog.cageId) {
      await prisma.cage.update({
        where: { id: dog.cageId },
        data: { status: 'EMPTY', lastUpdated: new Date() },
      });
    }

    // Assign new cage if provided
    if (newCageId) {
      const newCage = await prisma.cage.findUnique({ where: { id: newCageId }, include: { dog: true } });
      if (newCage?.dog) {
        res.status(400).json({ error: '선택한 케이지에 이미 강아지가 있습니다.' });
        return;
      }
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

export default router;

