import nodemailer from 'nodemailer';

export function getTransporter() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS } = process.env;
  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: SMTP_HOST,
    port: parseInt(SMTP_PORT || '587'),
    secure: parseInt(SMTP_PORT || '587') === 465,
    auth: { user: SMTP_USER, pass: SMTP_PASS },
  });
}

export async function sendMail(opts: {
  to: string;
  subject: string;
  html: string;
  attachments?: { filename: string; path: string }[];
}): Promise<void> {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[Mail] SMTP ayarlanmamış, mail gönderilmedi.');
    return;
  }
  await transporter.sendMail({ from: process.env.SMTP_FROM, ...opts });
}
