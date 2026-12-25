import nodemailer from 'nodemailer';

export function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || '587'),
    secure: parseInt(SMTP_PORT || '587') === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 60_000,
  });
}

/**
 * Formats a clean RFC 5322 From header with display name.
 * Falls back to SMTP_USER if SMTP_FROM is empty so SPF/DMARC alignment is preserved.
 */
export function getFormattedFrom(displayName = '동물권단체 케어 (CARE)'): string {
  const safeName = displayName.replace(/[\r\n"]/g, '').trim();
  const raw = (process.env.SMTP_FROM || process.env.SMTP_USER || '').replace(/[\r\n]/g, '').trim();
  if (!raw) return safeName;
  // If user already configured "Name <email@domain>", keep it as-is
  if (raw.includes('<') && raw.includes('>')) return raw;
  return `"${safeName}" <${raw}>`;
}

/**
 * Strips HTML tags to build a clean multipart/alternative plain-text body,
 * which significantly improves inbox placement in Gmail / Naver / Daum.
 */
export function htmlToPlainText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<\/(p|div|h[1-6]|tr|li)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/td>/gi, ' : ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/**
 * Wraps an HTML fragment in a valid HTML5 document with lang="ko" and UTF-8 charset.
 */
export function wrapHtmlDocument(html: string): string {
  if (/<!doctype html|<html[\s>]/i.test(html)) return html;
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:16px;background-color:#ffffff;font-family:'Apple SD Gothic Neo','Malgun Gothic','Noto Sans KR',sans-serif;color:#24243a;">
${html}
</body>
</html>`;
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  attachments?: { filename: string; path: string }[];
}): Promise<void> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[Mail] SMTP ayarlanmamış, mail gönderilmedi.');
    return;
  }
  const cleanHeader = (val?: string) => (val ? val.replace(/[\r\n]+/g, ' ').trim() : undefined);
  const safeTo = cleanHeader(opts.to) || '';
  const safeSubject = cleanHeader(opts.subject) || '';
  const safeReplyTo = cleanHeader(opts.replyTo || process.env.SMTP_USER || process.env.SMTP_FROM);
  const wrappedHtml = wrapHtmlDocument(opts.html);
  const plainText = opts.text || htmlToPlainText(opts.html);
  await transporter.sendMail({
    from: getFormattedFrom(),
    to: safeTo,
    subject: safeSubject,
    replyTo: safeReplyTo,
    attachments: opts.attachments,
    html: wrappedHtml,
    text: plainText,
  });
}
