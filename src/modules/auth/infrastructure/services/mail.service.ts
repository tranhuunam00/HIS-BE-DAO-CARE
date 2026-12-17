import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import { EMAIL_CODE_MESSAGES } from '../../domain/constants/auth.constants';

export const MAIL_ENV = {
  SMTP_HOST: 'SMTP_HOST',
  SMTP_PORT: 'SMTP_PORT',
  SMTP_USER: 'SMTP_USER',
  SMTP_PASS: 'SMTP_PASS',
  MAIL_FROM: 'MAIL_FROM',
  GMAIL_USER: 'ADMIN_EMAIL_ADDRESS',
  GMAIL_CLIENT_ID: 'GOOGLE_MAILER_CLIENT_ID',
  GMAIL_CLIENT_SECRET: 'GOOGLE_MAILER_CLIENT_SECRET',
  GMAIL_REFRESH_TOKEN: 'GOOGLE_MAILER_REFRESH_TOKEN',
} as const;
const DEFAULT_SMTP_PORT = 587;
const SMTP_SECURE_PORT = 465;
const PRODUCTION_ENV = 'production';
const SENDER_NAME = 'D-CARE';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/**
 * Gửi email: ưu tiên SMTP (SMTP_HOST...), nếu không có thì Gmail OAuth2 (GOOGLE_MAILER_*).
 * Ngoài production, khi gửi thất bại sẽ ghi nội dung ra log để kiểm thử cục bộ.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  private env(key: string): string {
    return (process.env[key] || '').trim();
  }

  private sender(): string {
    const from = this.env(MAIL_ENV.MAIL_FROM) || this.env(MAIL_ENV.SMTP_USER) || this.env(MAIL_ENV.GMAIL_USER);
    return from.includes('<') ? from : `"${SENDER_NAME}" <${from}>`;
  }

  private getTransporter(): Transporter | null {
    if (this.transporter) return this.transporter;
    if (this.env(MAIL_ENV.SMTP_HOST)) {
      const port = Number(this.env(MAIL_ENV.SMTP_PORT)) || DEFAULT_SMTP_PORT;
      this.transporter = nodemailer.createTransport({
        host: this.env(MAIL_ENV.SMTP_HOST),
        port,
        secure: port === SMTP_SECURE_PORT,
        auth: { user: this.env(MAIL_ENV.SMTP_USER), pass: this.env(MAIL_ENV.SMTP_PASS) },
      });
    } else if (this.env(MAIL_ENV.GMAIL_REFRESH_TOKEN) && this.env(MAIL_ENV.GMAIL_USER)) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: {
          type: 'OAuth2',
          user: this.env(MAIL_ENV.GMAIL_USER),
          clientId: this.env(MAIL_ENV.GMAIL_CLIENT_ID),
          clientSecret: this.env(MAIL_ENV.GMAIL_CLIENT_SECRET),
          refreshToken: this.env(MAIL_ENV.GMAIL_REFRESH_TOKEN),
        },
      });
    }
    return this.transporter;
  }

  async send(message: MailMessage): Promise<void> {
    const transporter = this.getTransporter();
    try {
      if (!transporter) throw new Error('Chưa cấu hình SMTP_* hoặc GOOGLE_MAILER_*');
      await transporter.sendMail({ from: this.sender(), ...message });
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      if (process.env.NODE_ENV === PRODUCTION_ENV) {
        this.logger.error(`Gửi email tới ${message.to} thất bại: ${reason}`);
        throw new ServiceUnavailableException(EMAIL_CODE_MESSAGES.SEND_FAILED);
      }
      this.logger.warn(`[DEV] Không gửi được email (${reason}). Nội dung gửi ${message.to}: ${message.text}`);
    }
  }
}
