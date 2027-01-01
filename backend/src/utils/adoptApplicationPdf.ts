import PDFDocument from 'pdfkit';
import fs from 'fs';

export interface AdoptPdfInput {
  applicationId?: string;
  type: string;
  animalName: string;
  person: string;
  phone: string;
  time?: string;
  duration?: string;
  reason?: string;
  answers: { label?: string; value?: string }[];
  createdAt?: Date;
}

const FONT_CANDIDATES = {
  regular: [
    '/usr/share/fonts/truetype/nanum/NanumGothic.ttf',
    '/usr/share/fonts/truetype/nanum/NanumBarunGothic.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc',
    'C:\\Windows\\Fonts\\malgun.ttf',
    'C:\\Windows\\Fonts\\gulim.ttc',
  ],
  bold: [
    '/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf',
    '/usr/share/fonts/truetype/nanum/NanumBarunGothicBold.ttf',
    '/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc',
    'C:\\Windows\\Fonts\\malgunbd.ttf',
  ],
};

function findFont(list: string[]): string | null {
  for (const p of list) {
    try {
      if (fs.existsSync(p)) return p;
    } catch {
      // ignore
    }
  }
  return null;
}

function sanitizeFilenamePart(raw: string, fallback: string): string {
  const cleaned = String(raw || '')
    .replace(/[\\/:*?"<>|\r\n]+/g, ' ')
    .trim()
    .slice(0, 30);
  return cleaned || fallback;
}

export function buildAdoptPdfFilename(input: {
  type: string;
  animalName?: string;
  person: string;
  createdAt?: Date;
}): string {
  const d = input.createdAt || new Date();
  const kst = new Date(d.getTime() + 9 * 60 * 60 * 1000);
  const ymd = kst.toISOString().slice(0, 10).replace(/-/g, '');
  const typePart = sanitizeFilenamePart(input.type, '신청');
  const animalPart = sanitizeFilenamePart(input.animalName || '미지정', '미지정');
  const personPart = sanitizeFilenamePart(input.person, '신청자');
  return `CARE_${typePart}신청서_${animalPart}_${personPart}_${ymd}.pdf`;
}

export async function generateAdoptApplicationPdf(input: AdoptPdfInput): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 44, bottom: 48, left: 42, right: 42 },
        bufferPages: true,
        info: {
          Title: `CARE ${input.type} 신청서 - ${input.person}`,
          Author: '동물권단체 케어 (CARE)',
          Subject: `${input.type} 신청서 (${input.animalName || '미지정'})`,
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const regularFontPath = findFont(FONT_CANDIDATES.regular);
      const boldFontPath = findFont(FONT_CANDIDATES.bold) || regularFontPath;

      const FONT_REG = regularFontPath ? 'KoreanRegular' : 'Helvetica';
      const FONT_BOLD = boldFontPath ? 'KoreanBold' : 'Helvetica-Bold';

      if (regularFontPath) doc.registerFont('KoreanRegular', regularFontPath);
      if (boldFontPath) doc.registerFont('KoreanBold', boldFontPath);

      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const leftX = doc.page.margins.left;
      const bottomLimit = doc.page.height - doc.page.margins.bottom - 14;

      const NAVY = '#2d3082';
      const LIGHT_NAVY = '#eef0fb';
      const BORDER = '#d8dce8';
      const TEXT_DARK = '#1e2036';
      const TEXT_MUTED = '#5a5f7a';
      const ROW_ALT = '#f8f9fc';

      const createdStr = (input.createdAt || new Date()).toLocaleString('ko-KR', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });

      // ── 1. Header Banner ───────────────────────────────────────────
      const headerHeight = 64;
      doc.roundedRect(leftX, doc.y, pageWidth, headerHeight, 8).fill(NAVY);

      const headerTop = doc.y;
      doc
        .fillColor('#c7cbf0')
        .font(FONT_REG)
        .fontSize(9)
        .text('동물권단체 케어 · CARE ADOPT', leftX + 18, headerTop + 13, {
          width: pageWidth - 36,
        });

      doc
        .fillColor('#ffffff')
        .font(FONT_BOLD)
        .fontSize(17)
        .text(`${input.type} 신청서`, leftX + 18, headerTop + 28, {
          width: pageWidth - 180,
        });

      if (input.applicationId) {
        doc
          .fillColor('#e0e3ff')
          .font(FONT_REG)
          .fontSize(8.5)
          .text(`접수번호: ${input.applicationId.slice(0, 8).toUpperCase()}`, leftX + pageWidth - 170, headerTop + 36, {
            width: 152,
            align: 'right',
          });
      }

      doc.y = headerTop + headerHeight + 14;

      // ── 2. Applicant Summary Grid ──────────────────────────────────
      const summaryRows: [string, string, string, string][] = [
        ['신청 유형', `${input.type} 신청`, '접수 일시', createdStr],
        ['대상 동물', input.animalName || '미지정', '신청자 성함', input.person || '-'],
        ['연락처', input.phone || '-', '연락 가능 시간', input.time || '-'],
      ];
      if (input.duration) {
        summaryRows.push(['임시보호 기간', input.duration, '비고', '']);
      }

      const col1W = 80;
      const col2W = (pageWidth - col1W * 2) / 2;
      const summaryRowH = 24;

      for (let i = 0; i < summaryRows.length; i++) {
        const [k1, v1, k2, v2] = summaryRows[i];
        const y = doc.y;

        doc.rect(leftX, y, col1W, summaryRowH).fillAndStroke(LIGHT_NAVY, BORDER);
        doc.rect(leftX + col1W, y, col2W, summaryRowH).fillAndStroke('#ffffff', BORDER);
        doc.rect(leftX + col1W + col2W, y, col1W, summaryRowH).fillAndStroke(LIGHT_NAVY, BORDER);
        doc.rect(leftX + col1W * 2 + col2W, y, col2W, summaryRowH).fillAndStroke('#ffffff', BORDER);

        doc.fillColor(NAVY).font(FONT_BOLD).fontSize(9).text(k1, leftX + 8, y + 7, { width: col1W - 14, height: summaryRowH - 10, lineBreak: false, ellipsis: true });
        doc.fillColor(TEXT_DARK).font(FONT_REG).fontSize(9.5).text(v1, leftX + col1W + 8, y + 7, { width: col2W - 14, height: summaryRowH - 10, lineBreak: false, ellipsis: true });
        doc.fillColor(NAVY).font(FONT_BOLD).fontSize(9).text(k2, leftX + col1W + col2W + 8, y + 7, { width: col1W - 14, height: summaryRowH - 10, lineBreak: false, ellipsis: true });
        doc.fillColor(TEXT_DARK).font(FONT_REG).fontSize(9.5).text(v2, leftX + col1W * 2 + col2W + 8, y + 7, { width: col2W - 14, height: summaryRowH - 10, lineBreak: false, ellipsis: true });

        doc.y = y + summaryRowH;
      }

      doc.y += 16;

      // ── 3. Section Title ───────────────────────────────────────────
      doc
        .fillColor(NAVY)
        .font(FONT_BOLD)
        .fontSize(12)
        .text('신청서 질문 및 답변 내역', leftX, doc.y);

      doc.y += 6;

      // ── 4. Answers Table ───────────────────────────────────────────
      const answers = (Array.isArray(input.answers) && input.answers.length > 0
        ? input.answers
        : input.reason
        ? [{ label: '신청 사유 / 문의 내용', value: input.reason }]
        : [{ label: '안내', value: '기재된 답변이 없습니다.' }]).slice(0, 100);

      const labelColW = Math.round(pageWidth * 0.38);
      const valueColW = pageWidth - labelColW;
      const cellPadX = 9;
      const cellPadY = 7;
      const MAX_PAGES = 20;

      const drawTableHeader = () => {
        const y = doc.y;
        const h = 24;
        doc.rect(leftX, y, labelColW, h).fillAndStroke(NAVY, NAVY);
        doc.rect(leftX + labelColW, y, valueColW, h).fillAndStroke(NAVY, NAVY);
        doc.fillColor('#ffffff').font(FONT_BOLD).fontSize(9).text('질문 항목', leftX + cellPadX, y + 7, { width: labelColW - cellPadX * 2 });
        doc.fillColor('#ffffff').font(FONT_BOLD).fontSize(9).text('답변 내용', leftX + labelColW + cellPadX, y + 7, { width: valueColW - cellPadX * 2 });
        doc.y = y + h;
      };

      drawTableHeader();

      for (let i = 0; i < answers.length; i++) {
        const label = String(answers[i]?.label || `항목 ${i + 1}`).trim().slice(0, 600);
        const value = (String(answers[i]?.value || '-').trim() || '-').slice(0, 1500);

        doc.font(FONT_BOLD).fontSize(8.8);
        const labelH = doc.heightOfString(label, { width: labelColW - cellPadX * 2, lineGap: 2 });
        doc.font(FONT_REG).fontSize(9);
        const valueH = doc.heightOfString(value, { width: valueColW - cellPadX * 2, lineGap: 2 });

        const rowH = Math.min(360, Math.max(24, Math.max(labelH, valueH) + cellPadY * 2));

        // If row won't fit on current page, add new page (up to MAX_PAGES) and redraw table header
        if (doc.y + rowH > bottomLimit) {
          if (doc.bufferedPageRange().count >= MAX_PAGES) break;
          doc.addPage();
          drawTableHeader();
        }

        const y = doc.y;
        const bgLeft = i % 2 === 0 ? ROW_ALT : '#f2f4fa';
        const bgRight = i % 2 === 0 ? '#ffffff' : '#fcfdff';

        doc.rect(leftX, y, labelColW, rowH).fillAndStroke(bgLeft, BORDER);
        doc.rect(leftX + labelColW, y, valueColW, rowH).fillAndStroke(bgRight, BORDER);

        doc
          .fillColor(TEXT_DARK)
          .font(FONT_BOLD)
          .fontSize(8.8)
          .text(label, leftX + cellPadX, y + cellPadY, {
            width: labelColW - cellPadX * 2,
            height: rowH - cellPadY * 2,
            lineGap: 2,
            ellipsis: true,
          });

        doc
          .fillColor(TEXT_DARK)
          .font(FONT_REG)
          .fontSize(9)
          .text(value, leftX + labelColW + cellPadX, y + cellPadY, {
            width: valueColW - cellPadX * 2,
            height: rowH - cellPadY * 2,
            lineGap: 2,
            ellipsis: true,
          });

        doc.y = y + rowH;
      }

      // ── 5. Footer on every page ────────────────────────────────────
      const range = doc.bufferedPageRange();
      const totalPages = range.count;
      for (let p = 0; p < totalPages; p++) {
        doc.switchToPage(range.start + p);
        const footerY = doc.page.height - 32;
        doc
          .moveTo(leftX, footerY - 6)
          .lineTo(leftX + pageWidth, footerY - 6)
          .lineWidth(0.5)
          .strokeColor(BORDER)
          .stroke();
        doc
          .fillColor(TEXT_MUTED)
          .font(FONT_REG)
          .fontSize(8)
          .text('동물권단체 케어 (CARE) 입양·임시보호 신청서', leftX, footerY, {
            width: pageWidth / 2,
            lineBreak: false,
          });
        doc
          .fillColor(TEXT_MUTED)
          .font(FONT_REG)
          .fontSize(8)
          .text(`${p + 1} / ${totalPages}`, leftX + pageWidth / 2, footerY, {
            width: pageWidth / 2,
            align: 'right',
            lineBreak: false,
          });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
