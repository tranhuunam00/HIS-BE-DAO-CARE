import { BadRequestException, ConflictException, HttpException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import {
  RequestEmailCodeUseCase,
  ResetPasswordWithEmailCodeUseCase,
  consumeEmailCode,
  generateEmailCode,
  hashEmailCode,
} from '../email-code.use-cases';
import { EMAIL_CODE_MAX_ATTEMPTS, EMAIL_CODE_MESSAGES } from '../../../domain/constants/auth.constants';
import { EmailVerificationCodeOrmEntity } from '../../../infrastructure/database/email-verification-code.entity';
import { MailService } from '../../../infrastructure/services/mail.service';
import { RoleOrmEntity } from '../../../infrastructure/database/role.entity';

/** Bộ giả lập EntityManager đủ cho các truy vấn của email-code.use-cases. */
function buildManager(opts: { user?: any; codes?: any[] }) {
  const codes = opts.codes ?? [];
  const codeRepo = {
    findOne: jest.fn(async ({ where }: any) => {
      const list = codes
        .filter((c) => c.email === where.email && c.purpose === where.purpose)
        .filter((c) => (where.consumedAt ? !c.consumedAt : true))
        .filter((c) => (where.expiresAt ? c.expiresAt > new Date() : true))
        .sort((a, b) => b.createdAt - a.createdAt);
      return list[0] ?? null;
    }),
    update: jest.fn(async (criteria: any, patch: any) => {
      codes
        .filter((c) => (typeof criteria === 'string' ? c.id === criteria : c.email === criteria.email && !c.consumedAt))
        .forEach((c) => Object.assign(c, patch));
    }),
    create: jest.fn((data: any) => ({ ...data })),
    save: jest.fn(async (row: any) => {
      const saved = { id: `c${codes.length}`, createdAt: new Date(), ...row };
      codes.push(saved);
      return saved;
    }),
  };
  const qb = (result: any) => {
    const b: any = {};
    ['where', 'andWhere', 'innerJoin'].forEach((m) => (b[m] = () => b));
    b.getOne = async () => result;
    return b;
  };
  const manager: any = {
    save: jest.fn(async (row: any) => row),
    getRepository: (entity: unknown) => {
      if (entity === EmailVerificationCodeOrmEntity) return codeRepo;
      if (entity === RoleOrmEntity) return { findOneBy: async ({ id }: any) => ({ id, name: id === 'staff-role' ? 'DOCTOR' : 'PATIENT' }) };
      return { createQueryBuilder: () => qb(opts.user ?? null) };
    },
  };
  return { manager, codes, codeRepo };
}

describe('email code helpers', () => {
  it('generates 6-digit codes and hashes them per email + purpose', () => {
    const code = generateEmailCode();
    expect(code).toMatch(/^\d{6}$/);
    expect(hashEmailCode('A@x.com', 'REGISTER', code)).toBe(hashEmailCode('a@x.com', 'REGISTER', code));
    expect(hashEmailCode('a@x.com', 'REGISTER', code)).not.toBe(hashEmailCode('a@x.com', 'RESET_PASSWORD', code));
  });

  const record = (over: any = {}) => ({
    id: 'c1',
    email: 'a@x.com',
    purpose: 'REGISTER',
    codeHash: hashEmailCode('a@x.com', 'REGISTER', '111111'),
    expiresAt: new Date(Date.now() + 60_000),
    attempts: 0,
    consumedAt: null,
    createdAt: new Date(),
    ...over,
  });

  it('consumes a correct code once', async () => {
    const { manager, codes } = buildManager({ codes: [record()] });
    await consumeEmailCode(manager, 'a@x.com', 'REGISTER', '111111');
    expect(codes[0].consumedAt).toBeInstanceOf(Date);
    await expect(consumeEmailCode(manager, 'a@x.com', 'REGISTER', '111111')).rejects.toThrow(BadRequestException);
  });

  it('counts wrong attempts and locks after the limit', async () => {
    const { manager, codes } = buildManager({ codes: [record()] });
    await expect(consumeEmailCode(manager, 'a@x.com', 'REGISTER', '999999')).rejects.toThrow(EMAIL_CODE_MESSAGES.INVALID);
    expect(codes[0].attempts).toBe(1);
    codes[0].attempts = EMAIL_CODE_MAX_ATTEMPTS;
    await expect(consumeEmailCode(manager, 'a@x.com', 'REGISTER', '111111')).rejects.toThrow(EMAIL_CODE_MESSAGES.TOO_MANY_ATTEMPTS);
  });

  it('rejects expired codes', async () => {
    const { manager } = buildManager({ codes: [record({ expiresAt: new Date(Date.now() - 1000) })] });
    await expect(consumeEmailCode(manager, 'a@x.com', 'REGISTER', '111111')).rejects.toThrow(EMAIL_CODE_MESSAGES.INVALID);
  });
});

describe('RequestEmailCodeUseCase', () => {
  const mail = () => ({ send: jest.fn(async () => undefined) }) as unknown as MailService & { send: jest.Mock };

  it('sends a register code to a new email and stores only its hash', async () => {
    const { manager, codes } = buildManager({});
    const mailer = mail();
    await new RequestEmailCodeUseCase({ manager } as unknown as DataSource, mailer).execute(' New@Mail.com ', 'REGISTER');
    expect(codes).toHaveLength(1);
    expect(codes[0].email).toBe('new@mail.com');
    const sentCode = (mailer.send.mock.calls[0][0] as any).text.match(/\d{6}/)[0];
    expect(codes[0].codeHash).toBe(hashEmailCode('new@mail.com', 'REGISTER', sentCode));
  });

  it('refuses register codes for an email that already has an account', async () => {
    const { manager } = buildManager({ user: { id: 'u1', isActive: true } });
    await expect(
      new RequestEmailCodeUseCase({ manager } as unknown as DataSource, mail()).execute('a@x.com', 'REGISTER'),
    ).rejects.toThrow(ConflictException);
  });

  it('answers the same for unknown emails on reset, without sending', async () => {
    const { manager, codes } = buildManager({});
    const mailer = mail();
    const res = await new RequestEmailCodeUseCase({ manager } as unknown as DataSource, mailer).execute('who@x.com', 'RESET_PASSWORD');
    expect(res.message).toBe(EMAIL_CODE_MESSAGES.SENT);
    expect(mailer.send).not.toHaveBeenCalled();
    expect(codes).toHaveLength(0);
  });

  it('never sends a reset code to a staff account (staff use username only)', async () => {
    const { manager, codes } = buildManager({ user: { id: 'u1', isActive: true, roleId: 'staff-role' } });
    const mailer = mail();
    const res = await new RequestEmailCodeUseCase({ manager } as unknown as DataSource, mailer).execute('bs@x.com', 'RESET_PASSWORD');
    expect(res.message).toBe(EMAIL_CODE_MESSAGES.SENT);
    expect(codes).toHaveLength(0);
    expect(mailer.send).not.toHaveBeenCalled();
  });

  it('enforces the resend cooldown', async () => {
    const { manager } = buildManager({ codes: [{ email: 'n@x.com', purpose: 'REGISTER', createdAt: new Date(), expiresAt: new Date(Date.now() + 1e5) }] });
    await expect(
      new RequestEmailCodeUseCase({ manager } as unknown as DataSource, mail()).execute('n@x.com', 'REGISTER'),
    ).rejects.toThrow(HttpException);
  });
});

describe('ResetPasswordWithEmailCodeUseCase', () => {
  it('sets the new password, revokes sessions and clears an auto lock', async () => {
    const user = { id: 'u1', isActive: true, passwordHash: 'old', refreshTokenHash: 'r', failedLoginCount: 9, lockedAt: new Date(), lockedBy: null, lockReason: 'x' };
    const { manager } = buildManager({
      user,
      codes: [{ id: 'c1', email: 'a@x.com', purpose: 'RESET_PASSWORD', codeHash: hashEmailCode('a@x.com', 'RESET_PASSWORD', '222222'), expiresAt: new Date(Date.now() + 1e5), attempts: 0, consumedAt: null, createdAt: new Date() }],
    });
    await new ResetPasswordWithEmailCodeUseCase({ manager } as unknown as DataSource).execute('a@x.com', '222222', 'newpass1');
    expect(await bcrypt.compare('newpass1', user.passwordHash)).toBe(true);
    expect(user).toMatchObject({ refreshTokenHash: null, failedLoginCount: 0, lockedAt: null });
  });

  it('refuses to reset a staff password by email', async () => {
    const user = { id: 'u1', isActive: true, roleId: 'staff-role', passwordHash: 'old' };
    const { manager } = buildManager({
      user,
      codes: [{ id: 'c1', email: 'a@x.com', purpose: 'RESET_PASSWORD', codeHash: hashEmailCode('a@x.com', 'RESET_PASSWORD', '222222'), expiresAt: new Date(Date.now() + 1e5), attempts: 0, consumedAt: null, createdAt: new Date() }],
    });
    await expect(
      new ResetPasswordWithEmailCodeUseCase({ manager } as unknown as DataSource).execute('a@x.com', '222222', 'newpass1'),
    ).rejects.toThrow(EMAIL_CODE_MESSAGES.INVALID);
    expect(user.passwordHash).toBe('old');
  });

  it('keeps an admin lock in place', async () => {
    const lockedAt = new Date();
    const user = { id: 'u1', isActive: true, passwordHash: 'old', lockedAt, lockedBy: 'admin', failedLoginCount: 0 };
    const { manager } = buildManager({
      user,
      codes: [{ id: 'c1', email: 'a@x.com', purpose: 'RESET_PASSWORD', codeHash: hashEmailCode('a@x.com', 'RESET_PASSWORD', '222222'), expiresAt: new Date(Date.now() + 1e5), attempts: 0, consumedAt: null, createdAt: new Date() }],
    });
    await new ResetPasswordWithEmailCodeUseCase({ manager } as unknown as DataSource).execute('a@x.com', '222222', 'newpass1');
    expect(user.lockedAt).toBe(lockedAt);
  });
});
