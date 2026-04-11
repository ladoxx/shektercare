import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// GET /api/dogs
router.get('/', authenticateToken, checkPermission('dog_view'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, sectionId, status, search, page = '1', limit = '50', fosterEligible, noRegistration } = req.query;
    const pageNum = Math.max(1, parseInt(page as string) || 1);
    const limitNum = Math.min(200, Math.max(1, parseInt(limit as string) || 50));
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

    res.json({ dogs, total, page: parseInt(page as string), limit: parseInt(limit as string) });
  } catch (error) {
    console.error('Get dogs error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// POST /api/dogs
router.post('/', authenticateToken, checkPermission('dog_create'), async (req: AuthRequest, res: Response): Promise<void> => {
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

    // SHELTER_MANAGER/STAFF는 자신의 보호소에만 강아지 등록 가능
    if (
      (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) &&
      req.user.shelterId && req.user.shelterId !== shelterId
    ) {
      res.status(403).json({ error: '자신의 보호소에만 강아지를 등록할 수 있습니다.' });
      return;
    }

    const dogData: any = {
      id: uuidv4(),
      name,
      photo,
      registrationNumber: normalizedRegNum,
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
      const cage = await prisma.cage.findUnique({
        where: { id: cageId },
        include: { _count: { select: { dogs: true } } },
      });
      if (cage && cage._count.dogs < cage.capacity) {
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

    // SHELTER_MANAGER/STAFF는 자신의 보호소 강아지만 조회 가능
    if ((req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) && dog.shelterId !== req.user.shelterId) {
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
router.put('/:id', authenticateToken, checkPermission('dog_edit'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const {
      name, photo, registrationNumber, breed, gender, age, weight, color,
      character, healthStatus, vaccineStatus, neutered, arrivalDate,
      shelterId, sectionId, specialCare, fosterEligible, notes,
    } = req.body;

    // SHELTER_MANAGER / STAFF는 자신의 보호소 강아지만 수정 가능
    if (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) {
      const existing = await prisma.dog.findUnique({ where: { id }, select: { shelterId: true } });
      if (!existing || existing.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
    }

    // 빈 문자열 → null 정규화
    const normalizedRegNum = registrationNumber?.trim() || null;

    // 등록번호 중복 확인 (자신 제외)
    if (normalizedRegNum) {
      const dup = await prisma.dog.findFirst({ where: { registrationNumber: normalizedRegNum, NOT: { id } } });
      if (dup) {
        res.status(409).json({ error: `이미 등록된 번호입니다: "${normalizedRegNum}" (${dup.name})` });
        return;
      }
    }

    // shelterId 변경은 SUPER_ADMIN만 가능
    const resolvedShelterId = req.user?.role === UserRole.SUPER_ADMIN ? shelterId : undefined;

    const dog = await prisma.dog.update({
      where: { id },
      data: {
        name,
        photo,
        registrationNumber: normalizedRegNum,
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
        ...(resolvedShelterId !== undefined && { shelterId: resolvedShelterId }),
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
router.delete('/:id', authenticateToken, checkPermission('dog_delete'), async (req: AuthRequest, res: Response): Promise<void> => {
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
router.post('/:id/hospital', authenticateToken, checkPermission('hospital_admit'), async (req: AuthRequest, res: Response): Promise<void> => {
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
router.post('/:id/return', authenticateToken, checkPermission('hospital_discharge'), async (req: AuthRequest, res: Response): Promise<void> => {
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
router.get('/:id/logs', authenticateToken, checkPermission('dog_view'), async (req: AuthRequest, res: Response): Promise<void> => {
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

    if (cageId) {
      const cage = await prisma.cage.findUnique({
        where: { id: cageId },
        include: { _count: { select: { dogs: true } } },
      });
      if (cage && cage._count.dogs >= cage.capacity) {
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

    // SHELTER_MANAGER/STAFF는 자신의 보호소만
    if (req.user?.role === UserRole.SHELTER_MANAGER || req.user?.role === UserRole.STAFF) {
      if (dog.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' }); return;
      }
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

    // STAFF can only transfer dogs within their own shelter
    if (req.user?.role === UserRole.STAFF) {
      if (dog.shelterId !== req.user.shelterId) {
        res.status(403).json({ error: '해당 보호소에 접근할 권한이 없습니다.' });
        return;
      }
      if (newShelterId !== req.user.shelterId) {
        res.status(403).json({ error: '다른 보호소로 이송할 권한이 없습니다.' });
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

    // Assign new cage if provided
    if (newCageId) {
      const newCage = await prisma.cage.findUnique({
        where: { id: newCageId },
        include: { _count: { select: { dogs: true } } },
      });
      if (newCage && newCage._count.dogs >= newCage.capacity) {
        res.status(400).json({ error: '선택한 케이지가 가득 찼습니다.' });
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

// POST /api/dogs/:id/deceased  (사망 처리 — SHELTER_MANAGER 이상)
router.post('/:id/deceased', authenticateToken,
  requireRole(UserRole.SUPER_ADMIN, UserRole.SHELTER_ADMIN, UserRole.SHELTER_MANAGER),
  async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { reason, notes, deceasedDate } = req.body;

    const dog = await prisma.dog.findUnique({ where: { id } });
    if (!dog) { res.status(404).json({ error: '강아지를 찾을 수 없습니다.' }); return; }

    // SHELTER_MANAGER는 자신의 보호소 개만
    if (req.user?.role === UserRole.SHELTER_MANAGER && dog.shelterId !== req.user.shelterId) {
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

export default router;

