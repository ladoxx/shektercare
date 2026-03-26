import ExcelJS from 'exceljs';

// ── 색상 팔레트 ─────────────────────────────────────────
const C = {
  headerBg:  'FF1F4E79', // 진파랑 (타이틀)
  subHdrBg:  'FF2E75B6', // 중간파랑 (보호이력 헤더)
  labelBg:   'FFD9E1F2', // 연파랑 (라벨)
  tblHdrBg:  'FFBDD7EE', // 연파랑 (테이블 헤더)
  nameBg:    'FFE2EFDA', // 연초록 (이름)
  photoBg:   'FFF5F5F5', // 연회색 (사진 영역 배경)
  rosterHdr: 'FF375623', // 진초록 (명단 헤더)
  rosterAlt: 'FFF2F2F2', // 짝수행
  white:     'FFFFFFFF',
  black:     'FF000000',
  darkText:  'FF1A1A1A',
  grayText:  'FF888888',
};

type Ext = 'png' | 'jpeg' | 'gif';

// ── 테두리 ───────────────────────────────────────────────
function b(s: 'thin' | 'medium' = 'thin'): ExcelJS.Border {
  return { style: s, color: { argb: C.black } };
}
function allBorder(s: 'thin' | 'medium' = 'thin'): Partial<ExcelJS.Borders> {
  const bd = b(s);
  return { top: bd, bottom: bd, left: bd, right: bd };
}
function outerBorder(tl: 'thin'|'medium', tr: 'thin'|'medium', bl: 'thin'|'medium', br: 'thin'|'medium'): Partial<ExcelJS.Borders> {
  return { top: b(tl), right: b(tr), bottom: b(bl), left: b(br) };
}

// ── 셀 설정 ──────────────────────────────────────────────
function sc(
  ws: ExcelJS.Worksheet, row: number, col: number,
  value: ExcelJS.CellValue,
  o: {
    bold?: boolean; fontSize?: number; fontColor?: string; italic?: boolean;
    bg?: string; align?: ExcelJS.Alignment['horizontal'];
    valign?: ExcelJS.Alignment['vertical']; wrap?: boolean;
    border?: Partial<ExcelJS.Borders> | null;
  } = {}
) {
  const cell = ws.getCell(row, col);
  cell.value = value;
  cell.font = {
    name: '맑은 고딕', bold: o.bold ?? false, italic: o.italic ?? false,
    size: o.fontSize ?? 10, color: { argb: o.fontColor ?? C.darkText },
  };
  if (o.bg) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.bg } };
  cell.alignment = {
    horizontal: o.align ?? 'left',
    vertical: o.valign ?? 'middle',
    wrapText: o.wrap ?? false,
  };
  if (o.border !== null) cell.border = o.border ?? allBorder('thin');
}

function merge(ws: ExcelJS.Worksheet, r1: number, c1: number, r2: number, c2: number) {
  ws.mergeCells(r1, c1, r2, c2);
}

// ── 유틸 ─────────────────────────────────────────────────
function statusText(s: string) {
  const m: Record<string, string> = {
    IN_SHELTER: '보호 중', HOSPITAL: '병원', TREATMENT: '치료 중',
    ADOPTED: '입양', QUARANTINE: '격리', RETURNED: '복귀', FOSTER: '임시보호',
  };
  return m[s] || s;
}

function fmtDate(d?: string | null) {
  if (!d) return '-';
  return new Date(d).toISOString().split('T')[0];
}

async function download(wb: ExcelJS.Workbook, filename: string) {
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

// ── 사진 가져오기 (CORS-safe) ────────────────────────────
async function fetchImg(photo: string): Promise<{ buffer: ArrayBuffer; ext: Ext } | null> {
  if (!photo) return null;
  try {
    const apiBase = `${window.location.protocol}//${window.location.hostname}:3001`;
    const url = photo.startsWith('http') ? photo : `${apiBase}${photo}`;
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const ct = resp.headers.get('content-type') || '';
    const ext: Ext = ct.includes('png') ? 'png' : ct.includes('gif') ? 'gif' : 'jpeg';
    const buffer = await resp.arrayBuffer();
    return { buffer, ext };
  } catch {
    return null;
  }
}

// ═══════════════════════════════════════════════════════
// 1. 개별 견사 카드 (A4 한 장)
// ═══════════════════════════════════════════════════════
//
//  ┌─────────────────────────────────────────────────┐  ← 배너 (A1:E1)
//  │              견  사  카  드                      │
//  ├──────────┬───────────────────┬──────────────────┤
//  │ 견사번호 │ Y-1-5             │                  │
//  ├──────────┼───────────────────┤    (사진)        │
//  │ 관리번호 │ Y-BF-0010-2       │                  │
//  ├──────────┼───────────────────┤                  │
//  │  이름    │      민  토        │                  │
//  ├──────────┼───────────────────┤                  │
//  │ 성별     │ 수컷 (중성화: Y)  │                  │
//  ├──────────┼───────────────────┤                  │
//  │ 나이     │ 3살               │                  │
//  ├──────────┼───────────────────┤                  │
//  │ 체중     │ 15 kg             │                  │
//  ├──────────┼───────────────────┴──────────────────┤
//  │ 견종     │ 믹스                                  │
//  ├──────────┼───────────────────────────────────────┤
//  │ 성격     │ 순함                                  │
//  ├──────────┼───────────────────────────────────────┤
//  │ 산책     │ 미확인                                │
//  ├──────────┼───────────────────────────────────────┤
//  │ 구조장소 │ 서울 보호소                           │
//  ├──────────┼───────────────────────────────────────┤
//  │ 구조일시 │ 2024-01-01                            │
//  ├──────────┼───────────────────────────────────────┤
//  │ 접종     │ 완료                                  │
//  ├──────────────────────────────────────────────────┤
//  │                  보  호  이  력                  │
//  ├──────────┬───────────────────────────────────────┤
//  │ 날짜     │ 업무내용                              │
//  ├──────────┼───────────────────────────────────────┤
//  │          │                                       │ × 10
//  └──────────┴───────────────────────────────────────┘
//
export async function exportDogCard(dog: any) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ShelterCare';
  const ws = wb.addWorksheet('견사카드');

  // ── 컬럼 너비 ──
  // A=라벨, B-C=값(사진 없는 쪽), D-E=사진
  ws.getColumn(1).width = 12;   // A
  ws.getColumn(2).width = 15;   // B
  ws.getColumn(3).width = 10;   // C
  ws.getColumn(4).width = 14;   // D (사진)
  ws.getColumn(5).width = 14;   // E (사진)

  // ── A4 페이지 설정 ──
  ws.pageSetup.paperSize = 9;
  ws.pageSetup.orientation = 'portrait';
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 1;
  ws.pageSetup.margins = { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };

  const cageNum = dog.cage?.number
    ? `${dog.section?.name ? dog.section.name + '-' : ''}${dog.cage.number}`
    : '-';
  const gender = `${dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-'}  |  중성화: ${dog.neutered ? 'Y' : 'N'}`;

  // ── Row 1: 타이틀 배너 ──
  ws.getRow(1).height = 36;
  merge(ws, 1, 1, 1, 5);
  sc(ws, 1, 1, '견  사  카  드', {
    bold: true, fontSize: 18, bg: C.headerBg, fontColor: C.white,
    align: 'center', valign: 'middle',
    border: allBorder('medium'),
  });

  // ── 사진 영역 배경 (D2:E8) — 사진이 없을 때 회색 박스 ──
  merge(ws, 2, 4, 8, 5);
  sc(ws, 2, 4, dog.photo ? '' : '사  진', {
    bg: C.photoBg, align: 'center', valign: 'middle',
    fontColor: C.grayText, fontSize: 13, italic: !dog.photo,
    border: {
      top: b('medium'), bottom: b('medium'),
      left: b('thin'), right: b('medium'),
    },
  });

  // ── 정보 행 (Row 2~13) ──
  // Rows 2-8: A=라벨, B-C=값, D-E=사진 영역
  // Rows 9-13: A=라벨, B-E=값 (전체 너비)
  const rows: { label: string; val: any; isName?: boolean; isWide?: boolean }[] = [
    { label: '견사번호', val: cageNum },
    { label: '관리번호', val: dog.registrationNumber || '-' },
    { label: '이름',     val: dog.name || '', isName: true },
    { label: '성별',     val: gender },
    { label: '나이',     val: dog.age != null ? `${dog.age}살` : '-' },
    { label: '체중',     val: dog.weight != null ? `${dog.weight} kg` : '-' },
    { label: '견종',     val: dog.breed || '-' },          // row 8  → wide부터
    { label: '성격',     val: dog.character || '-', isWide: true },
    { label: '산책',     val: '미확인', isWide: true },
    { label: '구조장소', val: dog.shelter?.name || '-', isWide: true },
    { label: '구조일시', val: fmtDate(dog.arrivalDate), isWide: true },
    { label: '접종',     val: dog.vaccineStatus || '-', isWide: true },
  ];

  rows.forEach(({ label, val, isName, isWide }, i) => {
    const r = i + 2; // row 2 ~ 13
    ws.getRow(r).height = isName ? 34 : 27;

    // 라벨 셀 (A열)
    sc(ws, r, 1, label, {
      bold: true, bg: C.labelBg, align: 'center', valign: 'middle',
      border: allBorder('thin'),
    });

    if (isWide) {
      // B-E 병합 (사진 없는 아래쪽)
      merge(ws, r, 2, r, 5);
      sc(ws, r, 2, val, {
        bg: C.white, align: 'left', valign: 'middle',
        border: allBorder('thin'),
      });
    } else {
      // B-C 병합 (사진 옆)
      merge(ws, r, 2, r, 3);
      sc(ws, r, 2, val, {
        bg: isName ? C.nameBg : C.white,
        bold: isName, fontSize: isName ? 15 : 10,
        align: isName ? 'center' : 'left', valign: 'middle',
        border: isName
          ? allBorder('medium')
          : { top: b('thin'), bottom: b('thin'), left: b('thin'), right: b('thin') },
      });
      // D-E는 사진 영역 병합 셀이 커버 (병합 유지)
    }
  });

  // ── Row 14: 보호이력 헤더 ──
  ws.getRow(14).height = 30;
  merge(ws, 14, 1, 14, 5);
  sc(ws, 14, 1, '보  호  이  력', {
    bold: true, fontSize: 13, bg: C.subHdrBg, fontColor: C.white,
    align: 'center', valign: 'middle', border: allBorder('medium'),
  });

  // ── Row 15: 컬럼 헤더 ──
  ws.getRow(15).height = 22;
  sc(ws, 15, 1, '날짜', {
    bold: true, bg: C.tblHdrBg, align: 'center', border: allBorder('thin'),
  });
  merge(ws, 15, 2, 15, 5);
  sc(ws, 15, 2, '업무내용', {
    bold: true, bg: C.tblHdrBg, align: 'center', border: allBorder('thin'),
  });

  // ── Row 16+: 보호이력 데이터 ──
  const logs = dog.statusLogs || [];
  const logCount = Math.max(logs.length, 10);
  for (let i = 0; i < logCount; i++) {
    const r = 16 + i;
    const log = logs[i];
    ws.getRow(r).height = 23;
    const bg = i % 2 === 0 ? C.white : C.rosterAlt;

    sc(ws, r, 1, log ? fmtDate(log.createdAt) : '', {
      bg, align: 'center', valign: 'middle', border: allBorder('thin'),
    });
    merge(ws, r, 2, r, 5);
    const content = log ? `[${statusText(log.status)}] ${log.notes || ''}`.trim() : '';
    sc(ws, r, 2, content, {
      bg, align: 'left', valign: 'middle', wrap: true, border: allBorder('thin'),
    });
  }

  // ── 사진 추가 ──
  if (dog.photo) {
    const imgData = await fetchImg(dog.photo);
    if (imgData) {
      const imgId = wb.addImage({ buffer: imgData.buffer, extension: imgData.ext });
      ws.addImage(imgId, {
        tl: { col: 3, row: 1 } as any,
        br: { col: 5, row: 8 } as any,
        editAs: 'oneCell',
      } as any);
    }
  }

  ws.pageSetup.printArea = `A1:E${15 + logCount + 1}`;

  await download(wb, `${dog.name}_견사카드.xlsx`);
}

// ═══════════════════════════════════════════════════════
// 2. 보호소 전체 명단 (가로 A4)
// ═══════════════════════════════════════════════════════
export async function exportShelterRoster(dogs: any[], shelterName: string) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'ShelterCare';
  const ws = wb.addWorksheet('강아지 명단');

  const colWidths = [5, 14, 14, 11, 7, 7, 6, 8, 13, 15, 14, 14, 8, 10, 10, 12, 20];
  colWidths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

  ws.pageSetup.paperSize = 9;
  ws.pageSetup.orientation = 'landscape';
  ws.pageSetup.fitToPage = true;
  ws.pageSetup.fitToWidth = 1;
  ws.pageSetup.fitToHeight = 0;
  ws.pageSetup.margins = { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 };

  const ncols = colWidths.length;

  // ── 타이틀 ──
  ws.getRow(1).height = 34;
  merge(ws, 1, 1, 1, ncols);
  sc(ws, 1, 1,
    `${shelterName}  —  강아지 명단  (${fmtDate(new Date().toISOString())} 기준)`,
    { bold: true, fontSize: 13, bg: C.rosterHdr, fontColor: C.white, align: 'center', border: allBorder('medium') }
  );

  // ── 컬럼 헤더 ──
  const headers = [
    '순번', '견사번호', '관리번호', '이름', '성별', '중성화',
    '나이', '체중(kg)', '견종', '성격', '건강상태', '접종상태',
    '특별관리', '임시보호가능', '상태', '입소일', '비고',
  ];
  ws.getRow(2).height = 22;
  headers.forEach((h, i) => {
    sc(ws, 2, i + 1, h, {
      bold: true, bg: C.tblHdrBg, align: 'center',
      fontSize: 10, border: allBorder('thin'),
    });
  });

  // ── 데이터 ──
  dogs.forEach((dog, idx) => {
    const r = idx + 3;
    ws.getRow(r).height = 20;
    const bg = idx % 2 === 0 ? C.white : C.rosterAlt;

    const cageNum = dog.cage?.number
      ? `${dog.section?.name ? dog.section.name + '-' : ''}${dog.cage.number}`
      : '-';

    const vals = [
      idx + 1, cageNum, dog.registrationNumber || '-', dog.name || '',
      dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-',
      dog.neutered ? 'Y' : 'N',
      dog.age ?? '-', dog.weight ?? '-', dog.breed || '-',
      dog.character || '-', dog.healthStatus || '-', dog.vaccineStatus || '-',
      dog.specialCare ? 'Y' : 'N', dog.fosterEligible ? 'Y' : 'N',
      statusText(dog.status), fmtDate(dog.arrivalDate), dog.notes || '',
    ];

    vals.forEach((v, i) => {
      const centerCols = new Set([0,1,2,4,5,6,7,12,13,14,15]);
      sc(ws, r, i + 1, v, {
        bg, align: centerCols.has(i) ? 'center' : 'left',
        valign: 'middle', wrap: i === 16,
        border: allBorder('thin'),
      });
    });
  });

  // ── 합계 행 ──
  const sumRow = dogs.length + 3;
  ws.getRow(sumRow).height = 22;
  merge(ws, sumRow, 1, sumRow, ncols);
  sc(ws, sumRow, 1, `합계: 총 ${dogs.length}마리`, {
    bold: true, bg: C.tblHdrBg, align: 'center',
    border: allBorder('medium'),
  });

  await download(wb, `${shelterName}_강아지명단_${fmtDate(new Date().toISOString())}.xlsx`);
}

// ═══════════════════════════════════════════════════════
// 3. 개별 견사 카드 — PDF (브라우저 인쇄)
// ═══════════════════════════════════════════════════════
export function exportDogCardPdf(dog: any) {
  const uploadsBase = typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001`
    : '';
  const photoUrl = dog.photo
    ? (dog.photo.startsWith('http') ? dog.photo : `${uploadsBase}${dog.photo}`)
    : null;

  const cageNum = dog.cage?.number
    ? `${dog.section?.name ? dog.section.name + '-' : ''}${dog.cage.number}`
    : '-';
  const gender = `${dog.gender === 'MALE' ? '수컷' : dog.gender === 'FEMALE' ? '암컷' : '-'}  |  중성화: ${dog.neutered ? 'Y' : 'N'}`;
  const logs: any[] = dog.statusLogs || [];

  const statusKo = (s: string) => ({ IN_SHELTER:'보호 중', HOSPITAL:'병원', TREATMENT:'치료 중', ADOPTED:'입양', QUARANTINE:'격리', RETURNED:'복귀', FOSTER:'임시보호' }[s] || s);
  const fmt = (d?: string | null) => d ? new Date(d).toISOString().split('T')[0] : '-';

  const rows = [
    ['견사번호', cageNum],
    ['관리번호', dog.registrationNumber || '-'],
    ['이름', dog.name || ''],
    ['성별', gender],
    ['나이', dog.age != null ? `${dog.age}살` : '-'],
    ['체중', dog.weight != null ? `${dog.weight} kg` : '-'],
    ['견종', dog.breed || '-'],
    ['성격', dog.character || '-'],
    ['구조장소', dog.shelter?.name || '-'],
    ['구조일시', fmt(dog.arrivalDate)],
    ['접종', dog.vaccineStatus || '-'],
  ];

  const logRows = Array.from({ length: Math.max(logs.length, 8) }, (_, i) => {
    const log = logs[i];
    return log
      ? `<tr><td>${fmt(log.createdAt)}</td><td>[${statusKo(log.status)}] ${log.notes || ''}</td></tr>`
      : '<tr><td>&nbsp;</td><td>&nbsp;</td></tr>';
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="ko"><head><meta charset="UTF-8">
<style>
  @media print { body { margin: 0; } @page { size: A4 portrait; margin: 10mm; } }
  body { font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; font-size: 12px; color: #111; }
  .card { max-width: 680px; margin: 0 auto; border: 2px solid #1f4e79; }
  .title { background: #1f4e79; color: #fff; text-align: center; font-size: 20px; font-weight: bold; padding: 12px; letter-spacing: 6px; }
  .body { display: flex; }
  .info { flex: 1; border-right: 1px solid #ccc; }
  .info table { width: 100%; border-collapse: collapse; }
  .info td { border: 1px solid #ccc; padding: 7px 10px; vertical-align: middle; }
  .info td:first-child { background: #d9e1f2; font-weight: bold; width: 80px; text-align: center; white-space: nowrap; }
  .name-val { background: #e2efda !important; font-size: 16px; font-weight: bold; text-align: center; }
  .photo { width: 160px; display: flex; align-items: center; justify-content: center; background: #f5f5f5; border-left: 1px solid #ccc; }
  .photo img { width: 160px; height: 200px; object-fit: cover; display: block; }
  .photo-placeholder { color: #aaa; font-size: 13px; }
  .hist-title { background: #2e75b6; color: #fff; text-align: center; font-size: 14px; font-weight: bold; padding: 8px; letter-spacing: 4px; border-top: 2px solid #1f4e79; }
  .hist table { width: 100%; border-collapse: collapse; }
  .hist th { background: #bdd7ee; border: 1px solid #ccc; padding: 6px; text-align: center; font-weight: bold; }
  .hist td { border: 1px solid #ccc; padding: 6px 8px; min-height: 22px; }
  .hist td:first-child { width: 90px; text-align: center; }
  .hist tr:nth-child(even) td { background: #f2f2f2; }
</style></head>
<body>
<div class="card">
  <div class="title">견  사  카  드</div>
  <div class="body">
    <div class="info">
      <table>
        ${rows.map(([label, val], i) => `
          <tr>
            <td>${label}</td>
            <td class="${i === 2 ? 'name-val' : ''}">${val}</td>
          </tr>`).join('')}
      </table>
    </div>
    <div class="photo">
      ${photoUrl
        ? `<img src="${photoUrl}" alt="${dog.name}" crossorigin="anonymous" />`
        : '<div class="photo-placeholder">사  진</div>'}
    </div>
  </div>
  <div class="hist-title">보  호  이  력</div>
  <div class="hist">
    <table>
      <tr><th>날짜</th><th>업무내용</th></tr>
      ${logRows}
    </table>
  </div>
</div>
<script>window.onload = function(){ window.print(); }</script>
</body></html>`;

  const win = window.open('', '_blank', 'width=800,height=900');
  if (win) {
    win.document.write(html);
    win.document.close();
  }
}
