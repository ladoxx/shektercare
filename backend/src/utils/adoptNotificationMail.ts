import { PrismaClient } from '@prisma/client';
import { sendMail } from './mailer.js';

const prisma = new PrismaClient();

export interface AdoptEmailConfig {
  enabled: boolean;
  recipientUserIds: string[];
  notifyTypes: string[];
  subject: string;
  body: string;
}

export const DEFAULT_ADOPT_EMAIL_CONFIG: AdoptEmailConfig = {
  enabled: true,
  recipientUserIds: [],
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

function renderTemplate(template: string, vars: Record<string, string>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{{${k}}}`).join(v);
  }
  return out;
}

export async function getAdoptEmailConfig(): Promise<AdoptEmailConfig> {
  const row = await prisma.websiteContent.findFirst({
    where: { section: 'email_adopt_application' },
  });
  if (!row?.content) return { ...DEFAULT_ADOPT_EMAIL_CONFIG };
  try {
    const parsed = JSON.parse(row.content);
    return {
      enabled: typeof parsed.enabled === 'boolean' ? parsed.enabled : true,
      recipientUserIds: Array.isArray(parsed.recipientUserIds) ? parsed.recipientUserIds : [],
      notifyTypes: Array.isArray(parsed.notifyTypes)
        ? parsed.notifyTypes
        : DEFAULT_ADOPT_EMAIL_CONFIG.notifyTypes,
      subject: parsed.subject || DEFAULT_ADOPT_EMAIL_CONFIG.subject,
      body: parsed.body || DEFAULT_ADOPT_EMAIL_CONFIG.body,
    };
  } catch {
    return { ...DEFAULT_ADOPT_EMAIL_CONFIG };
  }
}

export async function sendAdoptApplicationNotification(params: {
  type: string;
  animalName: string;
  person: string;
  phone: string;
  answers: { label?: string; value?: string }[];
  createdAt?: Date;
  overrideConfig?: Partial<AdoptEmailConfig>;
}): Promise<{ sentCount: number; recipients: string[] }> {
  const baseConfig = await getAdoptEmailConfig();
  const config: AdoptEmailConfig = { ...baseConfig, ...(params.overrideConfig || {}) };

  if (!config.enabled && !params.overrideConfig) {
    return { sentCount: 0, recipients: [] };
  }
  if (!params.overrideConfig && !config.notifyTypes.includes(params.type)) {
    return { sentCount: 0, recipients: [] };
  }
  if (!config.recipientUserIds.length) {
    return { sentCount: 0, recipients: [] };
  }

  const users = await prisma.user.findMany({
    where: { id: { in: config.recipientUserIds }, isActive: true },
    select: { email: true },
  });
  const emails = Array.from(new Set(users.map((u) => u.email).filter(Boolean)));
  if (emails.length === 0) {
    return { sentCount: 0, recipients: [] };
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
  const html = renderTemplate(config.body, bodyVars);

  await sendMail({
    to: emails.join(', '),
    subject,
    html,
  });

  return { sentCount: emails.length, recipients: emails };
}
