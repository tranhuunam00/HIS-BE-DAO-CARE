import { ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { PatientRegisterUseCase, PATIENT_REGISTER_MESSAGES } from '../patient-register.use-case';
import { PHONE_CLAIM_MESSAGES } from '../../services/patient-phone-claim.policy';
import { UserOrmEntity } from '../../../infrastructure/database/user.entity';
import { RoleOrmEntity } from '../../../infrastructure/database/role.entity';
import { PatientOrmEntity } from '../../../../reception/infrastructure/database/patient.entity';

describe('PatientRegisterUseCase', () => {
  let existingUser: UserOrmEntity | null;
  let profilesByPhone: PatientOrmEntity[];
  let visitCount: number;
  let saved: any[];
  let manager: any;

  const dto = { fullName: 'Nguyễn Văn An', phone: '0912345678', password: 'secret12', dob: '1990-05-15', gender: 'MALE' };

  beforeEach(() => {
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
    new PatientRegisterUseCase({ transaction: (fn: any) => fn(manager) } as unknown as DataSource);

  it('creates an account (username = phone) and a first profile', async () => {
    const result = await useCase().execute(dto);

    const user = saved.find((r) => r.username === dto.phone);
    expect(user).toMatchObject({ email: '0912345678@hisdaocare.com', roleId: 'patient-role', isActive: true });
    expect(user.passwordHash).not.toBe(dto.password);
    const patient = saved.find((r) => r.fullName === dto.fullName);
    expect(patient).toMatchObject({ phone: dto.phone, dob: dto.dob, gender: 'MALE' });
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
});
