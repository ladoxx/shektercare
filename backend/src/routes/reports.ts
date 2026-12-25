import { Router, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import ExcelJS from 'exceljs';
import { authenticateToken, checkPermission } from '../middleware/auth.js';
import { AuthRequest, UserRole } from '../types/index.js';

const router = Router();
const prisma = new PrismaClient();

// ── CARE 통일 컬러 팔레트 ─────────────────────────────────
const C = {
  navy:     'FF2D3082',
  tblHdrBg: 'FFE8ECF6',
  sumBg:    'FFE8ECF6',
  altRow:   'FFF8FAFC',
  white:    'FFFFFFFF',
  border:   'FFCBD5E1',
  borderDk: 'FF2D3082',
  darkText: 'FF1E293B',
};

function getDogStatusKorean(status: string): string {
  const map: Record<string, string> = {
    IN_SHELTER: '보호 중',
    HOSPITAL: '병원',
    TREATMENT: '치료 중',
    RETURNED: '복귀',
    ADOPTED: '입양',
    QUARANTINE: '격리',
    FOSTER: '임시보호',
    DECEASED: '사망',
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

function fmtDate(d?: Date | string | null): string {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function bd(style: 'thin' | 'medium' = 'thin', color = C.border): ExcelJS.Border {
  return { style, color: { argb: color } };
}

function allBorder(style: 'thin' | 'medium' = 'thin', color = C.border): Partial<ExcelJS.Borders> {
  const line = bd(style, color);
  return { top: line, bottom: line, left: line, right: line };
}

function mergeBanner(
  ws: ExcelJS.Worksheet,
  row: number,
  ncols: number,
  text: string,
  opts: { bg: string; fontColor: string; fontSize: number; height: number }
) {
  ws.getRow(row).height = opts.height;
  if (ncols > 1) ws.mergeCells(row, 1, row, ncols);
  for (let c = 1; c <= ncols; c++) {
    const cell = ws.getCell(row, c);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: opts.bg } };
    cell.border = {
      top: bd('medium', C.borderDk),
      bottom: bd('medium', C.borderDk),
      left: c === 1 ? bd('medium', C.borderDk) : undefined,
      right: c === ncols ? bd('medium', C.borderDk) : undefined,
    };
  }
  const topLeft = ws.getCell(row, 1);
  topLeft.value = text;
  topLeft.font = { name: '맑은 고딕', bold: true, size: opts.fontSize, color: { argb: opts.fontColor } };
  topLeft.alignment = { horizontal: 'center', vertical: 'middle' };
}

interface ReportCol {
  header: string;
  width: number;
  align: 'left' | 'center' | 'right';
  wrap?: boolean;
}

function buildStyledReport(
  sheetName: string,
  title: string,
  cols: ReportCol[],
  rows: (string | number)[][],
  summaryText: string
): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CARE Shelter Management';
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  const ncols = cols.length;
  cols.forEach((col, i) => {
    ws.getColumn(i + 1).width = col.width;
  });

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };

  // Row 1: Title Banner
  mergeBanner(ws, 1, ncols, title, {
    bg: C.navy,
    fontColor: C.white,
    fontSize: 13,
    height: 34,
  });

  // Row 2: Column Headers
  ws.getRow(2).height = 24;
  cols.forEach((col, i) => {
    const cell = ws.getCell(2, i + 1);
    cell.value = col.header;
    cell.font = { name: '맑은 고딕', bold: true, size: 10, color: { argb: C.navy } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: C.tblHdrBg } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: bd('thin', C.borderDk),
      bottom: bd('medium', C.borderDk),
      left: bd('thin', C.border),
      right: bd('thin', C.border),
    };
  });

  // Row 3+: Data Rows
  rows.forEach((vals, idx) => {
    const r = idx + 3;
    const bg = idx % 2 === 0 ? C.white : C.altRow;
    let maxLines = 1;
    vals.forEach((v, i) => {
      if (cols[i].wrap && v) {
        const lines = String(v)
          .split('\n')
          .reduce((acc, p) => acc + Math.max(1, Math.ceil(p.length / Math.max(12, cols[i].width - 2))), 0);
        if (lines > maxLines) maxLines = lines;
      }
    });
    ws.getRow(r).height = Math.max(21, Math.min(84, maxLines * 15 + 7));

    vals.forEach((v, i) => {
      const cell = ws.getCell(r, i + 1);
      // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
      const safeVal =
        typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
      cell.value = safeVal;
      cell.font = {
        name: '맑은 고딕',
        size: 10,
        bold: i === 1 && sheetName === '강아지 목록',
        color: { argb: C.darkText },
      };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bg } };
      cell.alignment = {
        horizontal: cols[i].align,
        vertical: 'middle',
        wrapText: Boolean(cols[i].wrap),
      };
      cell.border = allBorder('thin', C.border);
    });
  });

  // Summary Row
  const sumRow = rows.length + 3;
  mergeBanner(ws, sumRow, ncols, summaryText, {
    bg: C.sumBg,
    fontColor: C.navy,
    fontSize: 10,
    height: 24,
  });

  ws.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: Math.max(2, rows.length + 2), column: ncols },
  };

  return wb;
}

const isScoped = (role?: string) => role === UserRole.SHELTER_MANAGER || role === UserRole.STAFF;

// If a SHELTER_MANAGER or STAFF is scoped to a specific shelter, fail-closed if unassigned
function getAssignedShelterId(req: AuthRequest): string | null {
  if (isScoped(req.user?.role)) {
    return req.user?.shelterId || '__NONE__';
  }
  return null;
}

function buildDateFilter(startDate: unknown, endDate: unknown): { gte?: Date; lte?: Date } | undefined {
  const filter: { gte?: Date; lte?: Date } = {};
  if (typeof startDate === 'string' && startDate.trim()) {
    const d = new Date(startDate.trim());
    if (!Number.isNaN(d.getTime())) filter.gte = d;
  }
  if (typeof endDate === 'string' && endDate.trim()) {
    const d = new Date(`${endDate.trim()}T23:59:59.999Z`);
    if (!Number.isNaN(d.getTime())) filter.lte = d;
  }
  return Object.keys(filter).length > 0 ? filter : undefined;
}

// GET /api/reports/dogs
router.get('/dogs', authenticateToken, checkPermission('report_excel'), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { shelterId, status, startDate, endDate } = req.query;
    const scopedShelterId = getAssignedShelterId(req);

    const where: any = {};
    if (scopedShelterId) where.shelterId = scopedShelterId;
    else if (shelterId) where.shelterId = shelterId as string;
    if (status) where.status = status as string;
    const arrivalDateFilter = buildDateFilter(startDate, endDate);
    if (arrivalDateFilter) where.arrivalDate = arrivalDateFilter;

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
    const scopedShelterId = getAssignedShelterId(req);

    const where: any = {};
    if (scopedShelterId) {
      where.section = { shelterId: scopedShelterId };
    } else if (shelterId) {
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
        dogs: { select: { id: true, name: true, breed: true, status: true } },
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
    const scopedShelterId = getAssignedShelterId(req);

    const where: any = {};
    if (scopedShelterId) where.dog = { shelterId: scopedShelterId };
    const hospitalDateFilter = buildDateFilter(startDate, endDate);
    if (hospitalDateFilter) where.hospitalDate = hospitalDateFilter;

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
    const scopedShelterId = getAssignedShelterId(req);

    const where: any = {};
    if (scopedShelterId) where.dog = { shelterId: scopedShelterId };
    const adoptionDateFilter = buildDateFilter(startDate, endDate);
    if (adoptionDateFilter) where.adoptionDate = adoptionDateFilter;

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
    const { shelterId, status, startDate, endDate } = req.query;
    const scopedShelterId = getAssignedShelterId(req);
    const where: any = {};
    if (scopedShelterId) where.shelterId = scopedShelterId;
    else if (shelterId) where.shelterId = shelterId as string;
    if (status) where.status = status as string;
    const arrivalDateFilter = buildDateFilter(startDate, endDate);
    if (arrivalDateFilter) where.arrivalDate = arrivalDateFilter;

    const dogs = await prisma.dog.findMany({
      where,
      include: {
        shelter: { select: { name: true } },
        section: { select: { name: true } },
        cage: { select: { number: true } },
      },
      orderBy: { arrivalDate: 'desc' },
    });

    const cols: ReportCol[] = [
      { header: '순번', width: 6, align: 'center' },
      { header: '이름', width: 14, align: 'center' },
      { header: '등록번호', width: 16, align: 'center' },
      { header: '품종', width: 14, align: 'left' },
      { header: '성별', width: 8, align: 'center' },
      { header: '나이', width: 8, align: 'center' },
      { header: '체중(kg)', width: 10, align: 'center' },
      { header: '보호소', width: 16, align: 'center' },
      { header: '견사 위치', width: 12, align: 'center' },
      { header: '상태', width: 10, align: 'center' },
      { header: '중성화', width: 8, align: 'center' },
      { header: '입소일', width: 12, align: 'center' },
      { header: '특별관리', width: 9, align: 'center' },
      { header: '건강상태', width: 18, align: 'left', wrap: true },
      { header: '백신상태', width: 16, align: 'left', wrap: true },
      { header: '비고', width: 26, align: 'left', wrap: true },
    ];

    const rows = dogs.map((dog, idx) => [
      idx + 1,
      dog.name,
      dog.registrationNumber || '-',
      dog.breed || '-',
      dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-',
      dog.age != null ? `${dog.age}살` : '-',
      dog.weight ?? '-',
      dog.shelter?.name || '-',
      dog.cage ? `${dog.section?.name ? `${dog.section.name}-` : ''}${dog.cage.number}번` : '-',
      getDogStatusKorean(dog.status),
      dog.neutered ? 'Y' : 'N',
      fmtDate(dog.arrivalDate),
      dog.specialCare ? 'Y' : 'N',
      dog.healthStatus || '-',
      dog.vaccineStatus || '-',
      dog.notes || '',
    ]);

    const period = startDate || endDate ? ` · 기간: ${startDate || '전체'} ~ ${endDate || '오늘'}` : '';
    const workbook = buildStyledReport(
      '강아지 목록',
      `CARE 강아지 현황 보고서  (기준일: ${fmtDate(new Date())}${period})`,
      cols,
      rows,
      `합계: 총 ${dogs.length}마리`
    );

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="dogs_report_${fmtDate(new Date())}.xlsx"`);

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
    const { shelterId } = req.query;
    const scopedShelterId = getAssignedShelterId(req);
    const where: any = {};
    if (scopedShelterId) where.section = { shelterId: scopedShelterId };
    else if (shelterId) where.section = { shelterId: shelterId as string };

    const cages = await prisma.cage.findMany({
      where,
      include: {
        section: {
          include: {
            shelter: { select: { name: true } },
          },
        },
        dogs: { select: { name: true, breed: true, status: true } },
      },
      orderBy: [{ section: { order: 'asc' } }, { number: 'asc' }],
    });

    const cols: ReportCol[] = [
      { header: '순번', width: 6, align: 'center' },
      { header: '보호소', width: 16, align: 'center' },
      { header: '구역', width: 12, align: 'center' },
      { header: '케이지 번호', width: 12, align: 'center' },
      { header: '상태', width: 11, align: 'center' },
      { header: '강아지 이름', width: 16, align: 'left', wrap: true },
      { header: '품종', width: 16, align: 'left', wrap: true },
      { header: '강아지 상태', width: 12, align: 'center' },
      { header: '메모', width: 26, align: 'left', wrap: true },
      { header: '최근 업데이트', width: 13, align: 'center' },
    ];

    const rows = cages.map((cage, idx) => {
      const firstDog = cage.dogs[0];
      return [
        idx + 1,
        cage.section?.shelter?.name || '-',
        cage.section?.name || '-',
        `${cage.number}번`,
        getCageStatusKorean(cage.status),
        cage.dogs.map((d) => d.name).join(', ') || '-',
        cage.dogs.map((d) => d.breed || '').filter(Boolean).join(', ') || '-',
        firstDog ? getDogStatusKorean(firstDog.status) : '-',
        cage.notes || '',
        fmtDate(cage.lastUpdated),
      ];
    });

    const workbook = buildStyledReport(
      '케이지 현황',
      `CARE 케이지 현황 보고서  (기준일: ${fmtDate(new Date())})`,
      cols,
      rows,
      `합계: 총 ${cages.length}개 케이지`
    );

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="cages_report_${fmtDate(new Date())}.xlsx"`);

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
    const { startDate, endDate } = req.query;
    const scopedShelterId = getAssignedShelterId(req);
    const where: any = {};
    if (scopedShelterId) where.dog = { shelterId: scopedShelterId };
    const hospitalDateFilter = buildDateFilter(startDate, endDate);
    if (hospitalDateFilter) where.hospitalDate = hospitalDateFilter;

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

    const cols: ReportCol[] = [
      { header: '순번', width: 6, align: 'center' },
      { header: '구분', width: 11, align: 'center' },
      { header: '강아지 이름', width: 13, align: 'center' },
      { header: '보호소', width: 15, align: 'center' },
      { header: '동물병원', width: 16, align: 'left' },
      { header: '방문/입원일', width: 12, align: 'center' },
      { header: '퇴원일', width: 12, align: 'center' },
      { header: '진료 · 검사 내용', width: 22, align: 'left', wrap: true },
      { header: '진단 요약', width: 24, align: 'left', wrap: true },
      { header: '처치 · 처방', width: 24, align: 'left', wrap: true },
      { header: '비고', width: 20, align: 'left', wrap: true },
    ];

    const rows = records.map((record: any, idx) => [
      idx + 1,
      record.recordType || '진료',
      record.dog?.name || '-',
      record.dog?.shelter?.name || '-',
      record.hospitalName || '-',
      fmtDate(record.hospitalDate),
      record.returnDate ? fmtDate(record.returnDate) : (record.recordType === '입원' ? '재원 중' : '-'),
      record.reason || '-',
      record.diagnosis || '-',
      record.treatment || '-',
      record.notes || '',
    ]);

    const period = startDate || endDate ? ` · 기간: ${startDate || '전체'} ~ ${endDate || '오늘'}` : '';
    const workbook = buildStyledReport(
      '병원 기록',
      `CARE 병원 · 검사 기록 보고서  (기준일: ${fmtDate(new Date())}${period})`,
      cols,
      rows,
      `합계: 총 ${records.length}건`
    );

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="hospital_report_${fmtDate(new Date())}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  } catch (error) {
    console.error('Export hospital error:', error);
    res.status(500).json({ error: '서버 오류가 발생했습니다.' });
  }
});

export default router;
