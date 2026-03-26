import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';
import { authenticateToken, checkPermission } from '../middleware/auth.js';
import { AuthRequest } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

function getDogStatusKorean(status: string): string {
  const map: Record<string, string> = {
    IN_SHELTER: '보호 중',
    HOSPITAL: '병원',
    TREATMENT: '치료 중',
    RETURNED: '복귀',
    ADOPTED: '입양',
    QUARANTINE: '격리',
  };
  return map[status] || status;
}

function getCageStatusKorean(status: string): string {
  const map: Record<string, string> = {
    EMPTY: '비어있음',
    OCCUPIED: '사용 중',
    HOSPITAL: '병원',
    CLEANING: '청소 중',
    MAINTENANCE: '수리 중',
  };
  return map[status] || status;
}

// GET /api/reports/dogs
router.get('/dogs', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, status, startDate, endDate } = req.query;

    const where: any = {};
    if (shelterId) where.shelterId = shelterId as string;
    if (status) where.status = status as string;
    if (startDate || endDate) {
      where.arrivalDate = {};
      if (startDate) where.arrivalDate.gte = new Date(startDate as string);
      if (endDate) where.arrivalDate.lte = new Date(endDate as string);
    }

    const dogs = await prisma.dog.findMany({
      where,
      include: {
        shelter: { select: { name: true } },
        section: { select: { name: true } },
        cage: { select: { number: true } },
      },
      orderBy: { arrivalDate: 'desc' },
    });

    res.json(dogs);
  } catch (error) {
    console.error('Dog report error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/cages
router.get('/cages', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId } = req.query;

    const where: any = {};
    if (shelterId) {
      where.section = { shelterId: shelterId as string };
    }

    const cages = await prisma.cage.findMany({
      where,
      include: {
        section: {
          include: {
            shelter: { select: { name: true } },
          },
        },
        dog: { select: { id: true, name: true, breed: true, status: true } },
      },
      orderBy: [{ section: { shelter: { name: 'asc' } } }, { number: 'asc' }],
    });

    res.json(cages);
  } catch (error) {
    console.error('Cage report error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/hospital
router.get('/hospital', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = req.query;

    const where: any = {};
    if (startDate || endDate) {
      where.hospitalDate = {};
      if (startDate) where.hospitalDate.gte = new Date(startDate as string);
      if (endDate) where.hospitalDate.lte = new Date(endDate as string);
    }

    const records = await prisma.hospitalRecord.findMany({
      where,
      include: {
        dog: {
          include: {
            shelter: { select: { name: true } },
          },
        },
      },
      orderBy: { hospitalDate: 'desc' },
    });

    res.json(records);
  } catch (error) {
    console.error('Hospital report error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/adoption
router.get('/adoption', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { startDate, endDate } = req.query;

    const where: any = {};
    if (startDate || endDate) {
      where.adoptionDate = {};
      if (startDate) where.adoptionDate.gte = new Date(startDate as string);
      if (endDate) where.adoptionDate.lte = new Date(endDate as string);
    }

    const records = await prisma.adoptionRecord.findMany({
      where,
      include: {
        dog: {
          include: {
            shelter: { select: { name: true } },
          },
        },
      },
      orderBy: { adoptionDate: 'desc' },
    });

    res.json(records);
  } catch (error) {
    console.error('Adoption report error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/export/dogs
router.get('/export/dogs', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, status } = req.query;
    const where: any = {};
    if (shelterId) where.shelterId = shelterId as string;
    if (status) where.status = status as string;

    const dogs = await prisma.dog.findMany({
      where,
      include: {
        shelter: { select: { name: true } },
        section: { select: { name: true } },
        cage: { select: { number: true } },
      },
      orderBy: { arrivalDate: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('강아지 목록');

    sheet.columns = [
      { header: '이름', key: 'name', width: 15 },
      { header: '등록번호', key: 'registrationNumber', width: 20 },
      { header: '품종', key: 'breed', width: 15 },
      { header: '성별', key: 'gender', width: 10 },
      { header: '나이', key: 'age', width: 10 },
      { header: '체중(kg)', key: 'weight', width: 12 },
      { header: '색상', key: 'color', width: 12 },
      { header: '보호소', key: 'shelter', width: 20 },
      { header: '구역', key: 'section', width: 12 },
      { header: '케이지', key: 'cage', width: 12 },
      { header: '상태', key: 'status', width: 12 },
      { header: '중성화', key: 'neutered', width: 10 },
      { header: '입소일', key: 'arrivalDate', width: 15 },
      { header: '특별관리', key: 'specialCare', width: 12 },
      { header: '건강상태', key: 'healthStatus', width: 20 },
      { header: '백신상태', key: 'vaccineStatus', width: 20 },
      { header: '비고', key: 'notes', width: 30 },
    ];

    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF4CAF50' },
    };

    dogs.forEach(dog => {
      sheet.addRow({
        name: dog.name,
        registrationNumber: dog.registrationNumber || '',
        breed: dog.breed || '',
        gender: dog.gender === 'MALE' ? '수컷' : '암컷',
        age: dog.age ? `${dog.age}살` : '',
        weight: dog.weight || '',
        color: dog.color || '',
        shelter: dog.shelter?.name || '',
        section: dog.section?.name || '',
        cage: dog.cage ? `${dog.cage.number}번` : '',
        status: getDogStatusKorean(dog.status),
        neutered: dog.neutered ? '예' : '아니오',
        arrivalDate: dog.arrivalDate ? new Date(dog.arrivalDate).toLocaleDateString('ko-KR') : '',
        specialCare: dog.specialCare ? '예' : '아니오',
        healthStatus: dog.healthStatus || '',
        vaccineStatus: dog.vaccineStatus || '',
        notes: dog.notes || '',
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="dogs_report_${Date.now()}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export dogs error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/export/cages
router.get('/export/cages', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const cages = await prisma.cage.findMany({
      include: {
        section: {
          include: {
            shelter: { select: { name: true } },
          },
        },
        dog: { select: { name: true, breed: true, status: true } },
      },
      orderBy: [{ section: { order: 'asc' } }, { number: 'asc' }],
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('케이지 현황');

    sheet.columns = [
      { header: '보호소', key: 'shelter', width: 20 },
      { header: '구역', key: 'section', width: 12 },
      { header: '케이지 번호', key: 'number', width: 12 },
      { header: '상태', key: 'status', width: 12 },
      { header: '강아지 이름', key: 'dogName', width: 15 },
      { header: '품종', key: 'dogBreed', width: 15 },
      { header: '강아지 상태', key: 'dogStatus', width: 12 },
      { header: '메모', key: 'notes', width: 30 },
      { header: '최근 업데이트', key: 'lastUpdated', width: 18 },
    ];

    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2196F3' },
    };

    cages.forEach(cage => {
      sheet.addRow({
        shelter: cage.section?.shelter?.name || '',
        section: cage.section?.name || '',
        number: cage.number,
        status: getCageStatusKorean(cage.status),
        dogName: cage.dog?.name || '',
        dogBreed: cage.dog?.breed || '',
        dogStatus: cage.dog ? getDogStatusKorean(cage.dog.status) : '',
        notes: cage.notes || '',
        lastUpdated: new Date(cage.lastUpdated).toLocaleDateString('ko-KR'),
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="cages_report_${Date.now()}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export cages error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

// GET /api/reports/export/hospital
router.get('/export/hospital', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const records = await prisma.hospitalRecord.findMany({
      include: {
        dog: {
          include: {
            shelter: { select: { name: true } },
          },
        },
      },
      orderBy: { hospitalDate: 'desc' },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('병원 기록');

    sheet.columns = [
      { header: '강아지 이름', key: 'dogName', width: 15 },
      { header: '보호소', key: 'shelter', width: 20 },
      { header: '입원일', key: 'hospitalDate', width: 15 },
      { header: '퇴원일', key: 'returnDate', width: 15 },
      { header: '입원 사유', key: 'reason', width: 25 },
      { header: '비고', key: 'notes', width: 30 },
    ];

    sheet.getRow(1).font = { bold: true };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FFFF9800' },
    };

    records.forEach(record => {
      sheet.addRow({
        dogName: record.dog?.name || '',
        shelter: record.dog?.shelter?.name || '',
        hospitalDate: new Date(record.hospitalDate).toLocaleDateString('ko-KR'),
        returnDate: record.returnDate ? new Date(record.returnDate).toLocaleDateString('ko-KR') : '재원 중',
        reason: record.reason || '',
        notes: record.notes || '',
      });
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="hospital_report_${Date.now()}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export hospital error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
