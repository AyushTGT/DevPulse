import nodemailer from 'nodemailer';
import { config } from '../../config/index.js';
import { logger } from '../../observability/logger.js';

let transporter: nodemailer.Transporter | null = null;

function getTransporter(): nodemailer.Transporter {
  if (!transporter) {
    if (!config.SMTP_HOST) {
      throw new Error('SMTP_HOST is not configured');
    }
    transporter = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      auth: config.SMTP_USER
        ? { user: config.SMTP_USER, pass: config.SMTP_PASS }
        : undefined,
    });
  }
  return transporter;
}

export interface EmailSendResult {
  success: boolean;
  error?: string;
}

export async function sendEmailNotification(
  to: string,
  subject: string,
  html: string,
): Promise<EmailSendResult> {
  try {
    const t = getTransporter();
    await t.sendMail({ from: config.SMTP_FROM, to, subject, html });
    return { success: true };
  } catch (err) {
    logger.error({ err, to }, 'Email send failed');
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function buildPREmailHTML(data: {
  prTitle: string;
  prNumber: number;
  repoFullName: string;
  authorLogin: string;
  ruleName: string;
}): string {
  return `
    <div style="font-family:sans-serif;max-width:600px">
      <h2 style="color:#e03e2d">DevPulse Alert: ${data.ruleName}</h2>
      <p><strong>PR #${data.prNumber}:</strong> ${data.prTitle}</p>
      <p><strong>Repository:</strong> ${data.repoFullName}</p>
      <p><strong>Author:</strong> @${data.authorLogin}</p>
      <a href="https://github.com/${data.repoFullName}/pull/${data.prNumber}"
         style="background:#0366d6;color:white;padding:8px 16px;border-radius:4px;text-decoration:none">
        View Pull Request
      </a>
    </div>
  `;
}
