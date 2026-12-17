import { BadRequestException, ConflictException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { DataSource, EntityManager, IsNull, MoreThan } from 'typeorm';
import * as bcrypt from 'bcrypt';
import {
  EMAIL_CODE_LENGTH,
  EMAIL_CODE_MAX_ATTEMPTS,
  EMAIL_CODE_MESSAGES,
  EMAIL_CODE_PURPOSE,
  EMAIL_CODE_RESEND_COOLDOWN_SECONDS,
  EMAIL_CODE_TTL_MINUTES,
  EmailCodePurpose,
  PASSWORD_HASH_ROUNDS,
  PATIENT_ROLE_NAME,
} from '../../domain/constants/auth.constants';
import { EmailVerificationCodeOrmEntity } from '../../infrastructure/database/email-verification-code.entity';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { MailService } from '../../infrastructure/services/mail.service';
import { isStaffAccount } from './staff-account.helper';

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60 * MS_PER_SECOND;
const PURPOSE_LABEL: Record<EmailCodePurpose, string> = {
  [EMAIL_CODE_PURPOSE.REGISTER]: 'đăng ký tài khoản D-CARE',
  [EMAIL_CODE_PURPOSE.RESET_PASSWORD]: 'đặt lại mật khẩu D-CARE',
};

export const normalizeEmail = (email: string): string => (email || '').trim().toLowerCase();

export function hashEmailCode(email: string, purpose: string, code: string): string {
  const secret = process.env.JWT_SECRET || 'email-code';
  return createHmac('sha256', secret).update(`${purpose}:${normalizeEmail(email)}:${code}`).digest('hex');
}

export function generateEmailCode(): string {
  return String(randomInt(0, 10 ** EMAIL_CODE_LENGTH)).padStart(EMAIL_CODE_LENGTH, '0');
}

/** Tìm tài khoản theo email: email đăng nhập, hoặc email trên hồ sơ bệnh nhân (tên đăng nhập = SĐT). */
export async function findUserByAccountEmail(manager: EntityManager, email: string): Promise<UserOrmEntity | null> {
  const normalized = normalizeEmail(email);
  const direct = await manager
    .getRepository(UserOrmEntity)
    .createQueryBuilder('u')
    .where('LOWER(u.email) = :email', { email: normalized })
    .getOne();
  if (direct) return direct;
  const patient = await manager
    .getRepository(PatientOrmEntity)
    .createQueryBuilder('p')
    .where('LOWER(p.email) = :email', { email: normalized })
    .andWhere('p.phone IS NOT NULL')
    .getOne();
  if (!patient?.phone) return null;
  return manager
    .getRepository(UserOrmEntity)
    .createQueryBuilder('u')
    .innerJoin('u.role', 'r')
    .where('u.username = :phone', { phone: patient.phone })
    .andWhere('r.name = :role', { role: PATIENT_ROLE_NAME })
    .getOne();
}

/** Kiểm tra mã mới nhất còn hạn; đúng thì đánh dấu đã dùng, sai thì tăng số lần thử. */
export async function consumeEmailCode(
  manager: EntityManager,
  email: string,
  purpose: EmailCodePurpose,
  code: string,
): Promise<void> {
  const repo = manager.getRepository(EmailVerificationCodeOrmEntity);
  const record = await repo.findOne({
    where: { email: normalizeEmail(email), purpose, consumedAt: IsNull(), expiresAt: MoreThan(new Date()) },
    order: { createdAt: 'DESC' },
  });
  if (!record) throw new BadRequestException(EMAIL_CODE_MESSAGES.INVALID);
  if (record.attempts >= EMAIL_CODE_MAX_ATTEMPTS) throw new BadRequestException(EMAIL_CODE_MESSAGES.TOO_MANY_ATTEMPTS);
  const expected = Buffer.from(record.codeHash, 'hex');
  const actual = Buffer.from(hashEmailCode(email, purpose, (code || '').trim()), 'hex');
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    await repo.update(record.id, { attempts: record.attempts + 1 });
    throw new BadRequestException(EMAIL_CODE_MESSAGES.INVALID);
  }
  await repo.update(record.id, { consumedAt: new Date() });
}

@Injectable()
export class RequestEmailCodeUseCase {
  constructor(
    private readonly dataSource: DataSource,
    private readonly mailService: MailService,
  ) {}

  async execute(rawEmail: string, purpose: EmailCodePurpose): Promise<{ message: string; expiresInMinutes: number }> {
    const email = normalizeEmail(rawEmail);
    const manager = this.dataSource.manager;
    const account = await findUserByAccountEmail(manager, email);

    if (purpose === EMAIL_CODE_PURPOSE.REGISTER && account) {
      throw new ConflictException(EMAIL_CODE_MESSAGES.EMAIL_TAKEN);
    }
    const result = { message: EMAIL_CODE_MESSAGES.SENT, expiresInMinutes: EMAIL_CODE_TTL_MINUTES };
    // Quên mật khẩu: không tiết lộ email có tài khoản hay không
    // Nhân viên không đặt lại mật khẩu qua email (do quản trị cấp lại)
    if (
      purpose === EMAIL_CODE_PURPOSE.RESET_PASSWORD &&
      (!account || !account.isActive || (await isStaffAccount(manager, account.roleId)))
    ) {
      return result;
    }

    const repo = manager.getRepository(EmailVerificationCodeOrmEntity);
    const last = await repo.findOne({ where: { email, purpose }, order: { createdAt: 'DESC' } });
    if (last) {
      const waitMs = last.createdAt.getTime() + EMAIL_CODE_RESEND_COOLDOWN_SECONDS * MS_PER_SECOND - Date.now();
      if (waitMs > 0) {
        throw new HttpException(
          EMAIL_CODE_MESSAGES.COOLDOWN.replace('{s}', String(Math.ceil(waitMs / MS_PER_SECOND))),
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const code = generateEmailCode();
    await repo.update({ email, purpose, consumedAt: IsNull() }, { consumedAt: new Date() });
    await repo.save(
      repo.create({
        email,
        purpose,
        codeHash: hashEmailCode(email, purpose, code),
        expiresAt: new Date(Date.now() + EMAIL_CODE_TTL_MINUTES * MS_PER_MINUTE),
        attempts: 0,
        consumedAt: null,
      }),
    );

    const label = PURPOSE_LABEL[purpose];
    await this.mailService.send({
      to: email,
      subject: `[D-CARE] Mã xác thực ${code}`,
      text: `Mã xác thực ${label} của bạn là ${code}. Mã có hiệu lực ${EMAIL_CODE_TTL_MINUTES} phút. Không chia sẻ mã này cho bất kỳ ai.`,
      html:
        `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;color:#0d223a">` +
        `<h2 style="color:#0c3060">D-CARE</h2><p>Mã xác thực ${label} của bạn:</p>` +
        `<p style="font-size:32px;font-weight:700;letter-spacing:8px;color:#057f71">${code}</p>` +
        `<p>Mã có hiệu lực ${EMAIL_CODE_TTL_MINUTES} phút. Không chia sẻ mã này cho bất kỳ ai, kể cả nhân viên D-CARE.</p>` +
        `<p style="color:#6b7a89;font-size:12px">Nếu bạn không yêu cầu, hãy bỏ qua email này.</p></div>`,
    });
    return result;
  }
}

@Injectable()
export class ResetPasswordWithEmailCodeUseCase {
  constructor(private readonly dataSource: DataSource) {}

  async execute(rawEmail: string, code: string, newPassword: string): Promise<{ message: string }> {
    const email = normalizeEmail(rawEmail);
    const manager = this.dataSource.manager;
    {
      const user = await findUserByAccountEmail(manager, email);
      if (!user || !user.isActive || (await isStaffAccount(manager, user.roleId))) {
        throw new BadRequestException(EMAIL_CODE_MESSAGES.INVALID);
      }
      await consumeEmailCode(manager, email, EMAIL_CODE_PURPOSE.RESET_PASSWORD, code);
      user.passwordHash = await bcrypt.hash(newPassword, PASSWORD_HASH_ROUNDS);
      user.refreshTokenHash = null;
      user.failedLoginCount = 0;
      // Chỉ mở khoá do nhập sai mật khẩu; khoá bởi quản trị (lockedBy) giữ nguyên
      if (user.lockedAt && !user.lockedBy) {
        user.lockedAt = null;
        user.lockReason = null;
      }
      await manager.save(user);
    }
    return { message: EMAIL_CODE_MESSAGES.RESET_DONE };
  }
}
