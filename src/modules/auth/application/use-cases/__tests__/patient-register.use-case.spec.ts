import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PatientRegisterUseCase, PATIENT_REGISTER_MESSAGES } from '../patient-register.use-case';
import { PHONE_CLAIM_MESSAGES } from '../../services/patient-phone-claim.policy';
import { UserOrmEntity } from '../../../infrastructure/database/user.entity';
import { RoleOrmEntity } from '../../../infrastructure/database/role.entity';
import { PatientOrmEntity } from '../../../../reception/infrastructure/database/patient.entity';
import { consumeEmailCode, findUserByAccountEmail } from '../email-code.use-cases';
import { EMAIL_CODE_MESSAGES } from '../../../domain/constants/auth.constants';

jest.mock('../email-code.use-cases', () => ({
  ...jest.requireActual('../email-code.use-cases'),
  consumeEmailCode: jest.fn(async () => undefined),
  findUserByAccountEmail: jest.fn(async () => null),
}));

describe('PatientRegisterUseCase', () => {
  let existingUser: UserOrmEntity | null;
  let profilesByPhone: PatientOrmEntity[];
  let visitCount: number;
  let saved: any[];
  let manager: any;

  const dto = { fullName: 'Nguyễn Văn An', phone: '0912345678', password: 'secret12', email: 'An@Gmail.com', emailCode: '123456', dob: '1990-05-15', gender: 'MALE' };

  beforeEach(() => {
    (consumeEmailCode as jest.Mock).mockClear().mockResolvedValue(undefined);
    (findUserByAccountEmail as jest.Mock).mockClear().mockResolvedValue(null);
    existingUser = null;
    profilesByPhone = [];
    visitCount = 0;
    saved = [];
    manager = {
      query: jest.fn(async (sql: string) => (sql.includes('MAX') ? [{ max: 41 }] : [])),
      findOne: jest.fn(async (entity: unknown) => (entity === UserOrmEntity ? existingUser : null)),
      findOneBy: jest.fn(async (entity: unknown) => (entity === RoleOrmEntity ? { id: 'patient-role' } : null)),
      find: jest.fn(async () => profilesByPhone),
      count: jest.fn(async () => visitCount),
      create: jest.fn((_entity: unknown, data: any) => ({ ...data })),
      save: jest.fn(async (entity: any) => {
        const row = { id: entity.id ?? `id-${saved.length}`, ...entity };
        saved.push(row);
        return row;
      }),
      getRepository: () => ({
        metadata: {
          name: 'PatientOrmEntity',
          tablePath: 'his.patients',
          findColumnWithPropertyName: () => ({ databaseName: 'patient_code' }),
        },
      }),
    };
  });

  const useCase = () =>
    new PatientRegisterUseCase({ manager, transaction: (fn: any) => fn(manager) } as unknown as DataSource);

  it('creates an account (username = phone) and a first profile', async () => {
    const result = await useCase().execute(dto);

    const user = saved.find((r) => r.username === dto.phone);
    expect(user).toMatchObject({ email: 'an@gmail.com', roleId: 'patient-role', isActive: true });
    expect(user.passwordHash).not.toBe(dto.password);
    const patient = saved.find((r) => r.fullName === dto.fullName);
    expect(patient).toMatchObject({ phone: dto.phone, dob: dto.dob, gender: 'MALE', email: 'an@gmail.com' });
    expect(consumeEmailCode).toHaveBeenCalledWith(manager, 'an@gmail.com', 'REGISTER', '123456');
    expect(patient.patientCode).toMatch(/^BN-\d{4}-0042$/);
    expect(result.linkedExistingProfile).toBe(false);
  });

  it('rejects a phone that already has an account', async () => {
    existingUser = { id: 'u' } as UserOrmEntity;

    await expect(useCase().execute(dto)).rejects.toThrow(new ConflictException(PATIENT_REGISTER_MESSAGES.ACCOUNT_EXISTS));
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('refuses to hand over profiles that already have a clinical history', async () => {
    profilesByPhone = [{ id: 'p1', fullName: 'Nguyễn Văn An', phone: dto.phone } as PatientOrmEntity];
    visitCount = 1;

    await expect(useCase().execute(dto)).rejects.toThrow(new ConflictException(PHONE_CLAIM_MESSAGES.HAS_CLINICAL_HISTORY));
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('takes over a booking-only profile with the same name and fills missing details', async () => {
    profilesByPhone = [
      { id: 'guest-1', fullName: 'NGUYEN VAN AN', phone: dto.phone, dob: null, gender: 'OTHER' } as unknown as PatientOrmEntity,
    ];

    const result = await useCase().execute(dto);

    expect(result.patientId).toBe('guest-1');
    expect(result.linkedExistingProfile).toBe(true);
    expect(saved.find((r) => r.id === 'guest-1')).toMatchObject({ dob: '1990-05-15', gender: 'MALE', fullName: 'Nguyễn Văn An' });
  });

  it('rejects an email already used by another account before checking the code', async () => {
    (findUserByAccountEmail as jest.Mock).mockResolvedValue({ id: 'other' });

    await expect(useCase().execute(dto)).rejects.toThrow(new ConflictException(EMAIL_CODE_MESSAGES.EMAIL_TAKEN));
    expect(consumeEmailCode).not.toHaveBeenCalled();
    expect(manager.save).not.toHaveBeenCalled();
  });

  it('creates an account by email only when phone is omitted', async () => {
    const { phone: _omit, ...emailOnlyDto } = dto;
    const result = await useCase().execute(emailOnlyDto);

    const user = saved.find((r) => r.email === 'an@gmail.com');
    expect(user).toMatchObject({ username: null, email: 'an@gmail.com', roleId: 'patient-role', isActive: true });
    const patient = saved.find((r) => r.fullName === dto.fullName);
    expect(patient).toMatchObject({ email: 'an@gmail.com', dob: dto.dob, gender: 'MALE' });
    expect(patient.phone).toMatch(/^EMAIL-/);
    expect(result.linkedExistingProfile).toBe(false);
  });

  it('creates nothing when the email code is wrong', async () => {
    (consumeEmailCode as jest.Mock).mockRejectedValue(new Error(EMAIL_CODE_MESSAGES.INVALID));

    await expect(useCase().execute(dto)).rejects.toThrow(EMAIL_CODE_MESSAGES.INVALID);
    expect(manager.save).not.toHaveBeenCalled();
  });
});
