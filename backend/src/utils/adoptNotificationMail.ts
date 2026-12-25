import { PrismaClient } from '@prisma/client';
import { v4 as uuidv4 } from 'uuid';
import { getFormattedFrom, getTransporter, htmlToPlainText, wrapHtmlDocument } from './mailer.js';
import { buildAdoptPdfFilename, generateAdoptApplicationPdf } from './adoptApplicationPdf.js';

const prisma = new PrismaClient();

const ADOPT_EMAIL_SECTION = 'email_adopt_application';

export interface AdoptEmailConfig {
  enabled: boolean;
  recipientUserIds: string[];
  extraEmails: string[];
  notifyTypes: string[];
  subject: string;
  body: string;
}

export interface FailedRecipient {
  email: string;
  error: string;
}

export interface LastAdoptMailStatus {
  at: string;
  status: 'sent' | 'partial' | 'skipped' | 'error';
  detail: string;
  recipients?: string[];
  failedRecipients?: FailedRecipient[];
}

let lastAdoptMailStatus: LastAdoptMailStatus | null = null;

export function getLastAdoptMailStatus(): LastAdoptMailStatus | null {
  return lastAdoptMailStatus;
}

export const DEFAULT_ADOPT_EMAIL_CONFIG: AdoptEmailConfig = {
  enabled: true,
  recipientUserIds: [],
  extraEmails: [],
  notifyTypes: ['입양', '임시보호', '상담'],
  subject: '[CARE ADOPT] 새 {{type}} 신청 접수 — {{animalName}} ({{person}})',
  body: `<div style="font-family: 'Noto Sans KR', sans-serif; color: #24243a; line-height: 1.6; max-width: 640px;">
  <h2 style="color: #2d3082; margin-bottom: 8px;">새 {{type}} 신청서가 접수되었습니다</h2>
  <p style="margin: 0 0 16px; color: #555;">
    <strong>대상 동물:</strong> {{animalName}}<br/>
    <strong>신청자:</strong> {{person}} ({{phone}})<br/>
    <strong>접수 일시:</strong> {{createdAt}}
  </p>
  <h3 style="color: #2d3082; font-size: 15px; margin: 18px 0 8px;">신청서 답변 내용</h3>
  {{answersHtml}}
  <p style="margin-top: 20px;">
    <a href="{{portalLink}}" style="display: inline-block; padding: 10px 18px; background: #2d3082; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: bold;">
      입양 포털 관리에서 확인하기 →
    </a>
  </p>
</div>`,
};

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildAnswersHtml(answers: { label?: string; value?: string }[]): string {
  if (!Array.isArray(answers) || answers.length === 0) {
    return '<p style="color: #777; font-size: 13px;">기재된 답변이 없습니다.</p>';
  }
  const rows = answers
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px 10px; border: 1px solid #e5e7eb; background: #faf9f6; font-weight: 600; font-size: 13px; width: 38%; vertical-align: top;">${escapeHtml(item.label || '')}</td>
        <td style="padding: 8px 10px; border: 1px solid #e5e7eb; font-size: 13px; white-space: pre-wrap; vertical-align: top;">${escapeHtml(item.value || '-')}</td>
      </tr>`
    )
    .join('');

  return `<table style="width: 100%; border-collapse: collapse; margin-top: 6px;">${rows}</table>`;
}

// Single-pass template replacement prevents second-order placeholder expansion
function renderTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? vars[key] : match
  );
}

const SIMPLE_EMAIL_RE = /^[^\s@,;<>":]+@[^\s@,;<>":]+\.[^\s@,;<>":]+$/;

function normalizeEmailList(raw: unknown): string[] {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
    ? raw.split(/[\s,;]+/)
    : [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    const cleaned = String(item || '').trim();
    if (!cleaned || !SIMPLE_EMAIL_RE.test(cleaned)) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(cleaned);
    }
  }
  return out;
}

function normalizeConfig(parsed: any): AdoptEmailConfig {
  const allowedTypes = new Set(['입양', '임시보호', '상담']);
  const rawTypes = Array.isArray(parsed?.notifyTypes)
    ? parsed.notifyTypes.filter((t: unknown): t is string => typeof t === 'string' && allowedTypes.has(t))
    : DEFAULT_ADOPT_EMAIL_CONFIG.notifyTypes;

  const rawRecipients = Array.isArray(parsed?.recipientUserIds)
    ? Array.from(
        new Set(
          parsed.recipientUserIds
            .map((id: unknown) => String(id || '').trim())
            .filter(Boolean)
        )
      )
    : [];

  return {
    enabled: typeof parsed?.enabled === 'boolean' ? parsed.enabled : true,
    recipientUserIds: (rawRecipients as string[]).slice(0, 20),
    extraEmails: normalizeEmailList(parsed?.extraEmails).slice(0, 20),
    notifyTypes: rawTypes.length > 0 ? rawTypes : (Array.isArray(parsed?.notifyTypes) ? [] : DEFAULT_ADOPT_EMAIL_CONFIG.notifyTypes),
    subject: typeof parsed?.subject === 'string' && parsed.subject.trim()
      ? parsed.subject
      : DEFAULT_ADOPT_EMAIL_CONFIG.subject,
    body: typeof parsed?.body === 'string' && parsed.body.trim()
      ? parsed.body
      : DEFAULT_ADOPT_EMAIL_CONFIG.body,
  };
}

export async function getAdoptEmailConfig(): Promise<AdoptEmailConfig> {
  const rows = await prisma.websiteContent.findMany({
    where: { section: ADOPT_EMAIL_SECTION },
    orderBy: { updatedAt: 'desc' },
  });

  if (rows.length === 0) return { ...DEFAULT_ADOPT_EMAIL_CONFIG };

  const parsedConfigs: AdoptEmailConfig[] = [];
  for (const row of rows) {
    if (!row.content) continue;
    try {
      parsedConfigs.push(normalizeConfig(JSON.parse(row.content)));
    } catch {
      // ignore corrupted row
    }
  }

  if (parsedConfigs.length === 0) return { ...DEFAULT_ADOPT_EMAIL_CONFIG };

  const withRecipients = parsedConfigs.find(
    (c) => c.recipientUserIds.length > 0 || c.extraEmails.length > 0
  );
  return withRecipients || parsedConfigs[0];
}

export async function saveAdoptEmailConfig(input: Partial<AdoptEmailConfig>): Promise<AdoptEmailConfig> {
  const current = await getAdoptEmailConfig();
  const normalized = normalizeConfig({ ...current, ...input });
  const serialized = JSON.stringify(normalized);

  const existingRows = await prisma.websiteContent.findMany({
    where: { section: ADOPT_EMAIL_SECTION },
    orderBy: { updatedAt: 'desc' },
  });

  if (existingRows.length === 0) {
    await prisma.websiteContent.create({
      data: {
        id: uuidv4(),
        section: ADOPT_EMAIL_SECTION,
        title: '입양·임보 신청 알림 이메일',
        content: serialized,
        order: 0,
        isVisible: false,
      },
    });
  } else {
    const [primary, ...duplicates] = existingRows;
    await prisma.websiteContent.update({
      where: { id: primary.id },
      data: {
        title: '입양·임보 신청 알림 이메일',
        content: serialized,
        isVisible: false,
      },
    });
    if (duplicates.length > 0) {
      await prisma.websiteContent.deleteMany({
        where: { id: { in: duplicates.map((d) => d.id) } },
      });
    }
  }

  return normalized;
}

export async function sendAdoptApplicationNotification(params: {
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
  overrideConfig?: Partial<AdoptEmailConfig>;
}): Promise<{
  sentCount: number;
  recipients: string[];
  failedRecipients: FailedRecipient[];
  skippedReason?: string;
}> {
  const baseConfig = await getAdoptEmailConfig();
  const config: AdoptEmailConfig = { ...baseConfig, ...(params.overrideConfig || {}) };
  const isTest = Boolean(params.overrideConfig);

  const recordSkip = (reason: string) => {
    console.warn(`[AdoptNotificationMail] Skipped (${params.type} / ${params.person}): ${reason}`);
    if (!isTest) {
      lastAdoptMailStatus = {
        at: new Date().toISOString(),
        status: 'skipped',
        detail: reason,
      };
    }
    return { sentCount: 0, recipients: [] as string[], failedRecipients: [] as FailedRecipient[], skippedReason: reason };
  };

  if (!config.enabled && !isTest) {
    return recordSkip('자동 이메일 알림이 꺼져 있습니다.');
  }
  if (!isTest && !config.notifyTypes.includes(params.type)) {
    return recordSkip(`신청 유형("${params.type}")이 알림 대상(${config.notifyTypes.join(', ')})에 포함되지 않았습니다.`);
  }

  const userIds = Array.isArray(config.recipientUserIds) ? config.recipientUserIds : [];
  const extraEmails = normalizeEmailList(config.extraEmails);

  if (userIds.length === 0 && extraEmails.length === 0) {
    return recordSkip('선택·저장된 수신자가 없습니다. 시스템 관리에서 수신자를 선택하고 저장해 주세요.');
  }

  const users = userIds.length > 0
    ? await prisma.user.findMany({
        where: { id: { in: userIds }, isActive: true },
        select: { id: true, name: true, email: true },
      })
    : [];

  const emails = normalizeEmailList([
    ...users.map((u) => u.email),
    ...extraEmails,
  ]);

  if (emails.length === 0) {
    return recordSkip('선택된 수신자 중 유효한 이메일 주소가 없습니다.');
  }

  const transporter = getTransporter();
  if (!transporter) {
    return recordSkip('SMTP 설정이 되어 있지 않습니다.');
  }

  const frontendUrl = (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, '');
  const portalLink = `${frontendUrl}/shelter/adopt-portal`;
  const createdStr = (params.createdAt || new Date()).toLocaleString('ko-KR', {
    timeZone: 'Asia/Seoul',
  });

  const subjectVars = {
    type: params.type,
    animalName: params.animalName || '미지정',
    person: params.person,
    phone: params.phone,
    createdAt: createdStr,
    portalLink,
    answersHtml: '',
  };

  const bodyVars = {
    type: escapeHtml(params.type),
    animalName: escapeHtml(params.animalName || '미지정'),
    person: escapeHtml(params.person),
    phone: escapeHtml(params.phone),
    createdAt: escapeHtml(createdStr),
    portalLink: escapeHtml(portalLink),
    answersHtml: buildAnswersHtml(params.answers),
  };

  const subject = renderTemplate(config.subject, subjectVars).replace(/[\r\n]+/g, ' ').trim();
  const rawHtml = renderTemplate(config.body, bodyVars);
  const html = wrapHtmlDocument(rawHtml);
  const text = htmlToPlainText(rawHtml);
  const fromAddress = getFormattedFrom('동물권단체 케어 (CARE)');
  const replyToAddress = (process.env.SMTP_USER || process.env.SMTP_FROM || '').replace(/[\r\n]+/g, '').trim() || undefined;

  // Generate PDF attachment of the application form (never block email if PDF fails)
  let pdfAttachments: { filename: string; content: Buffer; contentType: string }[] = [];
  try {
    const pdfBuffer = await generateAdoptApplicationPdf({
      applicationId: params.applicationId,
      type: params.type,
      animalName: params.animalName || '미지정',
      person: params.person,
      phone: params.phone,
      time: params.time,
      duration: params.duration,
      reason: params.reason,
      answers: params.answers,
      createdAt: params.createdAt,
    });
    const pdfFilename = buildAdoptPdfFilename({
      type: params.type,
      animalName: params.animalName || '미지정',
      person: params.person,
      createdAt: params.createdAt,
    });
    pdfAttachments = [
      {
        filename: pdfFilename,
        content: pdfBuffer,
        contentType: 'application/pdf',
      },
    ];
  } catch (pdfErr) {
    console.error('[AdoptNotificationMail] PDF generation failed (sending email without attachment):', pdfErr);
  }

  // Send individually to each recipient so SMTP servers never drop secondary recipients
  // and one bad address cannot block delivery to the remaining recipients.
  const sentRecipients: string[] = [];
  const failedRecipients: FailedRecipient[] = [];

  for (const email of emails) {
    try {
      const info = await transporter.sendMail({
        from: fromAddress,
        replyTo: replyToAddress,
        to: email,
        subject,
        text,
        html,
        attachments: pdfAttachments,
      });
      if (Array.isArray(info.rejected) && info.rejected.length > 0 && (!info.accepted || info.accepted.length === 0)) {
        const msg = `SMTP 서버가 수신 거부함 (${info.response || 'rejected'})`;
        console.error(`[AdoptNotificationMail] Rejected for ${email}: ${msg}`);
        failedRecipients.push({ email, error: msg });
      } else {
        console.log(`[AdoptNotificationMail] Sent (${params.type} / ${params.person}) -> ${email}`);
        sentRecipients.push(email);
      }
    } catch (err: any) {
      const errMsg = err?.response || err?.message || String(err);
      console.error(`[AdoptNotificationMail] SMTP error for ${email}:`, errMsg);
      failedRecipients.push({ email, error: String(errMsg).slice(0, 200) });
    }
  }

  if (!isTest) {
    if (sentRecipients.length === emails.length) {
      lastAdoptMailStatus = {
        at: new Date().toISOString(),
        status: 'sent',
        detail: `${params.type} 신청(${params.person}) 알림 ${sentRecipients.length}명 전원 발송 완료`,
        recipients: sentRecipients,
      };
    } else if (sentRecipients.length > 0) {
      lastAdoptMailStatus = {
        at: new Date().toISOString(),
        status: 'partial',
        detail: `${emails.length}명 중 ${sentRecipients.length}명 발송 성공, ${failedRecipients.length}명 실패`,
        recipients: sentRecipients,
        failedRecipients,
      };
    } else {
      lastAdoptMailStatus = {
        at: new Date().toISOString(),
        status: 'error',
        detail: `전체 ${failedRecipients.length}명 발송 실패: ${failedRecipients[0]?.error || 'SMTP 오류'}`,
        recipients: [],
        failedRecipients,
      };
    }
  }

  return {
    sentCount: sentRecipients.length,
    recipients: sentRecipients,
    failedRecipients,
  };
}
