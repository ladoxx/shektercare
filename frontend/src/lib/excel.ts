import ExcelJS from 'exceljs';

// ── CARE 통일 컬러 팔레트 ─────────────────────────────────
const C = {
  navy:      'FF2D3082', // CARE 메인 네이비 (타이틀)
  navySub:   'FF3E4299', // 섹션 헤더 네이비
  tblHdrBg:  'FFE8ECF6', // 테이블 헤더 연네이비
  labelBg:   'FFF1F4FA', // 라벨 연블루그레이
  nameBg:    'FFEDF7ED', // 이름 강조 연그린
  sumBg:     'FFE8ECF6', // 합계 행 배경
  altRow:    'FFF8FAFC', // 짝수 행 배경
  photoBg:   'FFF4F5F8', // 사진 박스 배경
  white:     'FFFFFFFF',
  border:    'FFCBD5E1', // 깔끔한 내부 테두리
  borderDk:  'FF2D3082', // 강조 외곽/헤더 테두리
  darkText:  'FF1E293B',
  subText:   'FF475569',
  grayText:  'FF94A3B8',
};

type Ext = 'png' | 'jpeg' | 'gif';

// ── 테두리 헬퍼 ──────────────────────────────────────────
function bd(style: 'thin' | 'medium' = 'thin', color = C.border): ExcelJS.Border {
  return { style, color: { argb: color } };
}

function allBorder(style: 'thin' | 'medium' = 'thin', color = C.border): Partial<ExcelJS.Borders> {
  const line = bd(style, color);
  return { top: line, bottom: line, left: line, right: line };
}

interface CellStyleOpts {
  bold?: boolean;
  fontSize?: number;
  fontColor?: string;
  italic?: boolean;
  bg?: string;
  align?: ExcelJS.Alignment['horizontal'];
  valign?: ExcelJS.Alignment['vertical'];
  wrap?: boolean;
  border?: Partial<ExcelJS.Borders> | null;
}

function sanitizeExcelCell(v: ExcelJS.CellValue): ExcelJS.CellValue {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) {
    return `'${v}`;
  }
  return v;
}

// ── 단일 셀 설정 ─────────────────────────────────────────
function sc(
  ws: ExcelJS.Worksheet,
  row: number,
  col: number,
  value: ExcelJS.CellValue,
  o: CellStyleOpts = {}
) {
  const cell = ws.getCell(row, col);
  cell.value = sanitizeExcelCell(value);
  cell.font = {
    name: '맑은 고딕',
    bold: o.bold ?? false,
    italic: o.italic ?? false,
    size: o.fontSize ?? 10,
    color: { argb: o.fontColor ?? C.darkText },
  };
  if (o.bg) {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.bg } };
  }
  cell.alignment = {
    horizontal: o.align ?? 'left',
    vertical: o.valign ?? 'middle',
    wrapText: o.wrap ?? false,
  };
  if (o.border !== null) {
    cell.border = o.border ?? allBorder('thin');
  }
}

// ── 병합 셀 전체에 테두리/배경까지 누락 없이 적용 ─────────
function mergeAndStyle(
  ws: ExcelJS.Worksheet,
  r1: number,
  c1: number,
  r2: number,
  c2: number,
  value: ExcelJS.CellValue,
  o: CellStyleOpts = {}
) {
  if (r1 !== r2 || c1 !== c2) {
    ws.mergeCells(r1, c1, r2, c2);
  }
  const border = o.border === null ? null : (o.border ?? allBorder('thin'));
  for (let r = r1; r <= r2; r++) {
    for (let c = c1; c <= c2; c++) {
      const cell = ws.getCell(r, c);
      if (o.bg) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.bg } };
      }
      if (border) {
        cell.border = {
          top: r === r1 ? border.top : undefined,
          bottom: r === r2 ? border.bottom : undefined,
          left: c === c1 ? border.left : undefined,
          right: c === c2 ? border.right : undefined,
        };
      }
    }
  }
  sc(ws, r1, c1, value, { ...o, border: null });
  if (border) {
    const topLeft = ws.getCell(r1, c1);
    topLeft.border = {
      top: border.top,
      left: border.left,
      bottom: r1 === r2 ? border.bottom : undefined,
      right: c1 === c2 ? border.right : undefined,
    };
  }
}

// ── 유틸 ─────────────────────────────────────────────────
function statusText(s?: string) {
  const m: Record<string, string> = {
    IN_SHELTER: '보호 중',
    HOSPITAL: '병원',
    TREATMENT: '치료 중',
    ADOPTED: '입양',
    QUARANTINE: '격리',
    RETURNED: '복귀',
    FOSTER: '임시보호',
    DECEASED: '사망',
  };
  return (s && m[s]) || s || '-';
}

function fmtDate(d?: string | Date | null) {
  if (!d) return '-';
  const dt = new Date(d);
  if (Number.isNaN(dt.getTime())) return '-';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function calcRowHeight(texts: string[], minHeight = 22, charsPerLine = 26): number {
  let maxLines = 1;
  for (const t of texts) {
    if (!t) continue;
    const paragraphs = String(t).split('\n');
    let lines = 0;
    for (const p of paragraphs) {
      lines += Math.max(1, Math.ceil(p.length / charsPerLine));
    }
    if (lines > maxLines) maxLines = lines;
  }
  return Math.max(minHeight, Math.min(90, maxLines * 15 + 8));
}

async function download(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// ── 사진 가져오기 + 원본 비율 계산 ───────────────────────
async function fetchImgWithSize(
  photo: string
): Promise<{ buffer: ArrayBuffer; ext: Ext; width: number; height: number } | null> {
  if (!photo) return null;
  try {
    const url = photo.startsWith('http') ? photo : `${window.location.origin}${photo}`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const isWebp = ct.includes('webp') || photo.toLowerCase().endsWith('.webp');
    let ext: Ext = ct.includes('png') ? 'png' : ct.includes('gif') ? 'gif' : 'jpeg';
    let buffer = await resp.arrayBuffer();

    // Measure natural dimensions and convert WebP to PNG (Excel does not support WebP)
    let width = 400;
    let height = 400;
    try {
      const blob = new Blob([buffer], { type: ct || 'image/jpeg' });
      const objUrl = URL.createObjectURL(blob);
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = async () => {
          width = img.naturalWidth || 400;
          height = img.naturalHeight || 400;
          if (isWebp) {
            try {
              const canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.drawImage(img, 0, 0, width, height);
                const pngBlob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
                if (pngBlob) {
                  buffer = await pngBlob.arrayBuffer();
                  ext = 'png';
                }
              }
            } catch {}
          }
          URL.revokeObjectURL(objUrl);
          resolve();
        };
        img.onerror = () => {
          URL.revokeObjectURL(objUrl);
          resolve();
        };
        img.src = objUrl;
      });
    } catch {}

    return { buffer, ext, width, height };
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════
// 1. 개별 견사 카드 (A4 세로 1페이지 최적화)
// ═══════════════════════════════════════════════════════
export async function exportDogCard(dog: any) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CARE Shelter Management';
  wb.created = new Date();
  const ws = wb.addWorksheet('견사카드', {
    views: [{ showGridLines: false }],
  });

  // ── 컬럼 너비 (총 ~72ch, A4 세로 최적) ──
  ws.getColumn(1).width = 13; // A: 라벨
  ws.getColumn(2).width = 18; // B: 값1
  ws.getColumn(3).width = 13; // C: 값2 / 라벨2
  ws.getColumn(4).width = 14; // D: 사진 좌
  ws.getColumn(5).width = 14; // E: 사진 우

  // ── A4 세로 페이지 설정 ──
  ws.pageSetup = {
    paperSize: 9,
    orientation: 'portrait',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 1,
    horizontalCentered: true,
    margins: { left: 0.45, right: 0.45, top: 0.45, bottom: 0.45, header: 0.2, footer: 0.2 },
  };

  const cageNum = dog.cage?.number
    ? `${dog.section?.name ? `${dog.section.name}-` : ''}${dog.cage.number}번`
    : '-';
  const genderText =
    dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-';
  const genderFull = `${genderText}  (중성화: ${dog.neutered ? '완료' : '미완료'})`;
  const ageWeight = `${dog.age != null ? `${dog.age}살` : '-'}  /  ${dog.weight != null ? `${dog.weight}kg` : '-'}`;

  // ── Row 1: 타이틀 배너 ──
  ws.getRow(1).height = 38;
  mergeAndStyle(ws, 1, 1, 1, 5, '견  사  카  드  (CARE)', {
    bold: true,
    fontSize: 16,
    bg: C.navy,
    fontColor: C.white,
    align: 'center',
    valign: 'middle',
    border: allBorder('medium', C.borderDk),
  });

  // ── 사진 영역 (D2:E8) ──
  mergeAndStyle(ws, 2, 4, 8, 5, dog.photo ? '' : '사진 없음', {
    bg: C.photoBg,
    align: 'center',
    valign: 'middle',
    fontColor: C.grayText,
    fontSize: 11,
    italic: !dog.photo,
    border: {
      top: bd('thin', C.border),
      bottom: bd('thin', C.border),
      left: bd('thin', C.border),
      right: bd('medium', C.borderDk),
    },
  });

  // ── 상단 기본 정보 (Row 2~8: A=라벨, B-C=값, D-E=사진) ──
  const topRows: { label: string; val: string; isName?: boolean }[] = [
    { label: '보호소', val: dog.shelter?.name || '-' },
    { label: '견사 위치', val: cageNum },
    { label: '이름', val: dog.name || '-', isName: true },
    { label: '관리번호', val: dog.registrationNumber || '-' },
    { label: '성별 · 중성화', val: genderFull },
    { label: '나이 · 체중', val: ageWeight },
    { label: '견종 · 상태', val: `${dog.breed || '-'}  |  ${statusText(dog.status)}` },
  ];

  topRows.forEach(({ label, val, isName }, idx) => {
    const r = 2 + idx;
    ws.getRow(r).height = isName ? 34 : 25;

    sc(ws, r, 1, label, {
      bold: true,
      bg: C.labelBg,
      fontColor: C.navy,
      align: 'center',
      border: {
        top: bd('thin', C.border),
        bottom: bd('thin', C.border),
        left: bd('medium', C.borderDk),
        right: bd('thin', C.border),
      },
    });

    mergeAndStyle(ws, r, 2, r, 3, val, {
      bg: isName ? C.nameBg : C.white,
      bold: isName,
      fontSize: isName ? 14 : 10,
      align: isName ? 'center' : 'left',
      wrap: true,
      border: allBorder('thin', C.border),
    });
  });

  // ── 하단 상세 정보 (Row 9~14: A=라벨, B-E=전체 너비) ──
  const wideRows: { label: string; val: string }[] = [
    { label: '입소일', val: `${fmtDate(dog.arrivalDate)}   |   임시보호 가능: ${dog.fosterEligible ? '가능' : '해당없음'}   |   특별관리: ${dog.specialCare ? '대상' : '해당없음'}` },
    { label: '성격', val: dog.character || '-' },
    { label: '건강상태', val: dog.healthStatus || '-' },
    { label: '접종상태', val: dog.vaccineStatus || '-' },
    { label: '특이사항', val: dog.notes || '-' },
  ];

  let curRow = 9;
  wideRows.forEach(({ label, val }) => {
    ws.getRow(curRow).height = calcRowHeight([val], 24, 48);
    sc(ws, curRow, 1, label, {
      bold: true,
      bg: C.labelBg,
      fontColor: C.navy,
      align: 'center',
      border: {
        top: bd('thin', C.border),
        bottom: bd('thin', C.border),
        left: bd('medium', C.borderDk),
        right: bd('thin', C.border),
      },
    });
    mergeAndStyle(ws, curRow, 2, curRow, 5, val, {
      bg: C.white,
      align: 'left',
      wrap: true,
      border: {
        top: bd('thin', C.border),
        bottom: bd('thin', C.border),
        left: bd('thin', C.border),
        right: bd('medium', C.borderDk),
      },
    });
    curRow++;
  });

  // ── 최근 병원 · 검사 기록 (있는 경우 최대 5건) ──
  const medicals: any[] = (dog.hospitalRecords || []).slice(0, 5);
  if (medicals.length > 0) {
    ws.getRow(curRow).height = 26;
    mergeAndStyle(ws, curRow, 1, curRow, 5, '병 원  ·  검 사  기 록', {
      bold: true,
      fontSize: 11,
      bg: C.navySub,
      fontColor: C.white,
      align: 'center',
      border: allBorder('medium', C.borderDk),
    });
    curRow++;

    ws.getRow(curRow).height = 22;
    sc(ws, curRow, 1, '날짜', {
      bold: true,
      bg: C.tblHdrBg,
      fontColor: C.navy,
      align: 'center',
      border: { top: bd('thin'), bottom: bd('thin'), left: bd('medium', C.borderDk), right: bd('thin') },
    });
    sc(ws, curRow, 2, '구분 · 병원', {
      bold: true,
      bg: C.tblHdrBg,
      fontColor: C.navy,
      align: 'center',
      border: allBorder('thin'),
    });
    mergeAndStyle(ws, curRow, 3, curRow, 5, '진료 · 진단 · 처방 내용', {
      bold: true,
      bg: C.tblHdrBg,
      fontColor: C.navy,
      align: 'center',
      border: { top: bd('thin'), bottom: bd('thin'), left: bd('thin'), right: bd('medium', C.borderDk) },
    });
    curRow++;

    medicals.forEach((m, idx) => {
      const bg = idx % 2 === 0 ? C.white : C.altRow;
      const summary = [m.reason, m.diagnosis ? `진단: ${m.diagnosis}` : '', m.treatment ? `처방: ${m.treatment}` : '']
        .filter(Boolean)
        .join(' / ');
      ws.getRow(curRow).height = calcRowHeight([summary], 22, 34);
      sc(ws, curRow, 1, fmtDate(m.hospitalDate), {
        bg,
        align: 'center',
        border: { top: bd('thin'), bottom: bd('thin'), left: bd('medium', C.borderDk), right: bd('thin') },
      });
      sc(ws, curRow, 2, `[${m.recordType || '진료'}] ${m.hospitalName || ''}`.trim(), {
        bg,
        align: 'center',
        wrap: true,
        border: allBorder('thin'),
      });
      mergeAndStyle(ws, curRow, 3, curRow, 5, summary || '-', {
        bg,
        align: 'left',
        wrap: true,
        border: { top: bd('thin'), bottom: bd('thin'), left: bd('thin'), right: bd('medium', C.borderDk) },
      });
      curRow++;
    });
  }

  // ── 보호 이력 섹션 ──
  ws.getRow(curRow).height = 26;
  mergeAndStyle(ws, curRow, 1, curRow, 5, '보  호  이  력', {
    bold: true,
    fontSize: 11,
    bg: C.navySub,
    fontColor: C.white,
    align: 'center',
    border: allBorder('medium', C.borderDk),
  });
  curRow++;

  ws.getRow(curRow).height = 22;
  sc(ws, curRow, 1, '날짜', {
    bold: true,
    bg: C.tblHdrBg,
    fontColor: C.navy,
    align: 'center',
    border: { top: bd('thin'), bottom: bd('thin'), left: bd('medium', C.borderDk), right: bd('thin') },
  });
  mergeAndStyle(ws, curRow, 2, curRow, 5, '업무 · 상태 변경 내용', {
    bold: true,
    bg: C.tblHdrBg,
    fontColor: C.navy,
    align: 'center',
    border: { top: bd('thin'), bottom: bd('thin'), left: bd('thin'), right: bd('medium', C.borderDk) },
  });
  curRow++;

  const logs: any[] = dog.statusLogs || [];
  const logCount = Math.max(logs.length, 8);
  for (let i = 0; i < logCount; i++) {
    const log = logs[i];
    const isLast = i === logCount - 1;
    const bg = i % 2 === 0 ? C.white : C.altRow;
    const content = log ? `[${statusText(log.status)}] ${log.notes || ''}`.trim() : '';
    ws.getRow(curRow).height = calcRowHeight([content], 21, 46);

    sc(ws, curRow, 1, log ? fmtDate(log.createdAt) : '', {
      bg,
      align: 'center',
      border: {
        top: bd('thin'),
        bottom: bd(isLast ? 'medium' : 'thin', isLast ? C.borderDk : C.border),
        left: bd('medium', C.borderDk),
        right: bd('thin'),
      },
    });
    mergeAndStyle(ws, curRow, 2, curRow, 5, content, {
      bg,
      align: 'left',
      wrap: true,
      border: {
        top: bd('thin'),
        bottom: bd(isLast ? 'medium' : 'thin', isLast ? C.borderDk : C.border),
        left: bd('thin'),
        right: bd('medium', C.borderDk),
      },
    });
    curRow++;
  }

  // ── 사진 비율 유지 삽입 (D2:E8 박스 중앙 배치) ──
  if (dog.photo) {
    const imgData = await fetchImgWithSize(dog.photo);
    if (imgData) {
      const boxW = 192; // D+E ~ 28ch ≈ 200px
      const boxH = 228; // Rows 2-8 ≈ 184pt ≈ 245px
      const scale = Math.min(boxW / imgData.width, boxH / imgData.height);
      const drawW = Math.round(imgData.width * scale);
      const drawH = Math.round(imgData.height * scale);
      const imgId = wb.addImage({ buffer: imgData.buffer, extension: imgData.ext });
      ws.addImage(imgId, {
        tl: { col: 3.08, row: 1.12 } as any,
        ext: { width: drawW, height: drawH },
      });
    }
  }

  ws.pageSetup.printArea = `A1:E${curRow - 1}`;
  await download(wb, `${dog.name || '강아지'}_견사카드_${fmtDate(new Date())}.xlsx`);
}

// ═══════════════════════════════════════════════════════
// 2. 보호소 전체 명단 (A4 가로, 틀고정 + 자동필터)
// ═══════════════════════════════════════════════════════
export async function exportShelterRoster(dogs: any[], shelterName: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'CARE Shelter Management';
  wb.created = new Date();
  const ws = wb.addWorksheet('강아지 명단', {
    views: [{ state: 'frozen', ySplit: 2 }],
  });

  const colDefs = [
    { header: '순번', width: 6, align: 'center' as const },
    { header: '보호소', width: 15, align: 'center' as const },
    { header: '견사', width: 11, align: 'center' as const },
    { header: '관리번호', width: 15, align: 'center' as const },
    { header: '이름', width: 13, align: 'center' as const },
    { header: '성별', width: 7, align: 'center' as const },
    { header: '중성화', width: 8, align: 'center' as const },
    { header: '나이', width: 7, align: 'center' as const },
    { header: '체중(kg)', width: 9, align: 'center' as const },
    { header: '견종', width: 14, align: 'left' as const },
    { header: '성격', width: 16, align: 'left' as const },
    { header: '건강상태', width: 16, align: 'left' as const },
    { header: '접종상태', width: 14, align: 'left' as const },
    { header: '특별관리', width: 9, align: 'center' as const },
    { header: '임보가능', width: 9, align: 'center' as const },
    { header: '상태', width: 10, align: 'center' as const },
    { header: '입소일', width: 12, align: 'center' as const },
    { header: '비고', width: 24, align: 'left' as const },
  ];

  colDefs.forEach((c, i) => {
    ws.getColumn(i + 1).width = c.width;
  });

  const ncols = colDefs.length;

  ws.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    horizontalCentered: true,
    margins: { left: 0.35, right: 0.35, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 },
  };

  // ── Row 1: 타이틀 배너 ──
  ws.getRow(1).height = 34;
  mergeAndStyle(
    ws,
    1,
    1,
    1,
    ncols,
    `${shelterName}  강아지 명단  (기준일: ${fmtDate(new Date())} · 총 ${dogs.length}마리)`,
    {
      bold: true,
      fontSize: 13,
      bg: C.navy,
      fontColor: C.white,
      align: 'center',
      border: allBorder('medium', C.borderDk),
    }
  );

  // ── Row 2: 컬럼 헤더 ──
  ws.getRow(2).height = 24;
  colDefs.forEach((col, i) => {
    sc(ws, 2, i + 1, col.header, {
      bold: true,
      fontSize: 10,
      bg: C.tblHdrBg,
      fontColor: C.navy,
      align: 'center',
      border: {
        top: bd('thin', C.borderDk),
        bottom: bd('medium', C.borderDk),
        left: bd('thin', C.border),
        right: bd('thin', C.border),
      },
    });
  });

  // ── Row 3+: 데이터 ──
  dogs.forEach((dog, idx) => {
    const r = idx + 3;
    const bg = idx % 2 === 0 ? C.white : C.altRow;
    const cageNum = dog.cage?.number
      ? `${dog.section?.name ? `${dog.section.name}-` : ''}${dog.cage.number}`
      : '-';

    const vals = [
      idx + 1,
      dog.shelter?.name || '-',
      cageNum,
      dog.registrationNumber || '-',
      dog.name || '',
      dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-',
      dog.neutered ? 'Y' : 'N',
      dog.age != null ? `${dog.age}살` : '-',
      dog.weight != null ? dog.weight : '-',
      dog.breed || '-',
      dog.character || '-',
      dog.healthStatus || '-',
      dog.vaccineStatus || '-',
      dog.specialCare ? 'Y' : 'N',
      dog.fosterEligible ? 'Y' : 'N',
      statusText(dog.status),
      fmtDate(dog.arrivalDate),
      dog.notes || '',
    ];

    ws.getRow(r).height = calcRowHeight(
      [String(vals[10]), String(vals[11]), String(vals[17])],
      21,
      18
    );

    vals.forEach((v, i) => {
      sc(ws, r, i + 1, v, {
        bg,
        bold: i === 4,
        align: colDefs[i].align,
        valign: 'middle',
        wrap: i === 10 || i === 11 || i === 12 || i === 17,
        border: allBorder('thin', C.border),
      });
    });
  });

  // ── 합계 행 ──
  const sumRow = dogs.length + 3;
  ws.getRow(sumRow).height = 24;
  mergeAndStyle(ws, sumRow, 1, sumRow, ncols, `합계: 총 ${dogs.length}마리`, {
    bold: true,
    fontSize: 10,
    bg: C.sumBg,
    fontColor: C.navy,
    align: 'center',
    border: allBorder('medium', C.borderDk),
  });

  // 자동 필터 (헤더~마지막 데이터행)
  ws.autoFilter = {
    from: { row: 2, column: 1 },
    to: { row: Math.max(2, dogs.length + 2), column: ncols },
  };

  await download(wb, `${shelterName}_강아지명단_${fmtDate(new Date())}.xlsx`);
}

// ═══════════════════════════════════════════════════════
// 3. 개별 견사 카드 — PDF (브라우저 인쇄, A4 전체)
// ═══════════════════════════════════════════════════════
export function exportDogCardPdf(dog: any) {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const rawPhotoUrl = dog.photo
    ? (dog.photo.startsWith('http') ? dog.photo : `${origin}${dog.photo}`)
    : null;
  const photoUrl =
    rawPhotoUrl && (/^https?:\/\//i.test(rawPhotoUrl) || rawPhotoUrl.startsWith('/uploads/'))
      ? rawPhotoUrl
      : null;

  const cageNum = dog.cage?.number
    ? `${dog.section?.name ? `${dog.section.name}-` : ''}${dog.cage.number}번`
    : '-';
  const gender = `${dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-'}  ·  중성화: ${dog.neutered ? '완료' : '미완료'}`;
  const logs: any[] = dog.statusLogs || [];

  const esc = (s: any) =>
    String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');

  const infoRows: [string, string, boolean][] = [
    ['보호소', dog.shelter?.name || '-', false],
    ['견사 위치', cageNum, false],
    ['이름', dog.name || '-', true],
    ['관리번호', dog.registrationNumber || '-', false],
    ['성별', gender, false],
    ['나이 · 체중', `${dog.age != null ? `${dog.age}살` : '-'}  /  ${dog.weight != null ? `${dog.weight}kg` : '-'}`, false],
    ['견종 · 상태', `${dog.breed || '-'}  |  ${statusText(dog.status)}`, false],
    ['성격', dog.character || '-', false],
    ['건강상태', dog.healthStatus || '-', false],
    ['접종상태', dog.vaccineStatus || '-', false],
    ['입소일', fmtDate(dog.arrivalDate), false],
  ];

  const logCount = Math.max(logs.length, 8);
  const logRows = Array.from({ length: logCount }, (_, i) => {
    const log = logs[i];
    return log
      ? `<tr><td class="log-date">${fmtDate(log.createdAt)}</td><td>[${esc(statusText(log.status))}] ${esc(log.notes || '')}</td></tr>`
      : `<tr><td class="log-date"></td><td></td></tr>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<title>${esc(dog.name)} 견사카드</title>
<style>
  @page { size: A4 portrait; margin: 12mm 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', Arial, sans-serif;
    font-size: 10.5pt;
    color: #1e293b;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .card {
    width: 190mm;
    border: 2px solid #2d3082;
    display: flex;
    flex-direction: column;
  }
  .title {
    background: #2d3082;
    color: #fff;
    text-align: center;
    font-size: 16pt;
    font-weight: bold;
    padding: 11px 0;
    letter-spacing: 6px;
  }
  .body {
    display: flex;
    flex-direction: row;
    border-top: 1.5px solid #2d3082;
  }
  .info { flex: 1; }
  .info table { width: 100%; border-collapse: collapse; height: 100%; }
  .info td {
    border: 1px solid #cbd5e1;
    padding: 6px 10px;
    vertical-align: middle;
    line-height: 1.4;
  }
  .info td.lbl {
    background: #f1f4fa;
    font-weight: bold;
    width: 82px;
    text-align: center;
    white-space: nowrap;
    font-size: 9.5pt;
    color: #2d3082;
  }
  .info td.name-val {
    background: #edf7ed;
    font-size: 15pt;
    font-weight: bold;
    text-align: center;
    letter-spacing: 2px;
    padding: 9px;
  }
  .photo-box {
    width: 190px;
    min-width: 190px;
    border-left: 1.5px solid #2d3082;
    background: #f4f5f8;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: hidden;
    padding: 10px;
  }
  .photo-box img {
    display: block;
    max-width: 100%;
    max-height: 240px;
    width: auto;
    height: auto;
    object-fit: contain;
    border-radius: 6px;
  }
  .photo-placeholder { color: #94a3b8; font-size: 11pt; text-align: center; }
  .hist-title {
    background: #3e4299;
    color: #fff;
    text-align: center;
    font-size: 11.5pt;
    font-weight: bold;
    padding: 7px 0;
    letter-spacing: 4px;
    border-top: 1.5px solid #2d3082;
  }
  .hist table { width: 100%; border-collapse: collapse; }
  .hist th {
    background: #e8ecf6;
    color: #2d3082;
    border: 1px solid #cbd5e1;
    padding: 6px 8px;
    text-align: center;
    font-weight: bold;
    font-size: 9.5pt;
  }
  .hist td {
    border: 1px solid #cbd5e1;
    padding: 5px 8px;
    font-size: 9.5pt;
    height: 22px;
  }
  .hist td.log-date { width: 92px; text-align: center; white-space: nowrap; }
  .hist tr:nth-child(even) td { background: #f8fafc; }
</style>
</head>
<body>
<div class="card">
  <div class="title">견&nbsp;&nbsp;사&nbsp;&nbsp;카&nbsp;&nbsp;드</div>
  <div class="body">
    <div class="info">
      <table>
        ${infoRows
          .map(
            ([label, val, isName]) =>
              `<tr><td class="lbl">${esc(label)}</td><td class="${isName ? 'name-val' : ''}">${esc(val)}</td></tr>`
          )
          .join('')}
      </table>
    </div>
    <div class="photo-box">
      ${
        photoUrl
          ? `<img src="${esc(photoUrl)}" alt="${esc(dog.name)}" crossorigin="anonymous" />`
          : `<div class="photo-placeholder">사진 없음</div>`
      }
    </div>
  </div>
  <div class="hist-title">보&nbsp;&nbsp;호&nbsp;&nbsp;이&nbsp;&nbsp;력</div>
  <div class="hist">
    <table>
      <tr><th style="width:92px">날짜</th><th>업무 · 상태 변경 내용</th></tr>
      ${logRows}
    </table>
  </div>
</div>
<script>
  window.onload = function () {
    var img = document.querySelector('.photo-box img');
    if (img && !img.complete) {
      img.onload = function () { window.print(); };
      img.onerror = function () { window.print(); };
    } else {
      window.print();
    }
  };
</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=860,height=1000');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}
