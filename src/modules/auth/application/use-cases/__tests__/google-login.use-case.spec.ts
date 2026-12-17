import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import { GoogleLoginUseCase } from '../google-login.use-case';
import { User } from '../../../domain/entities/user.entity';
import { IUserRepository } from '../../../domain/repositories/user.repository.interface';
import { RoleOrmEntity } from '../../../infrastructure/database/role.entity';
import { PermissionOrmEntity } from '../../../infrastructure/database/permission.entity';
import { PatientOrmEntity } from '../../../../reception/infrastructure/database/patient.entity';
import { StaffOrmEntity } from '../../../../org/infrastructure/database/staff.entity';

describe('GoogleLoginUseCase', () => {
  const googleClientId = 'google-client-id.apps.googleusercontent.com';
  const originalFetch = (global as any).fetch;
  const originalGoogleMailerClientId = process.env.GOOGLE_MAILER_CLIENT_ID;

  let usersDb: Map<string, User>;
  let patientsByEmail: PatientOrmEntity[];
  let mockUserRepository: jest.Mocked<IUserRepository>;
  let mockJwtService: jest.Mocked<Pick<JwtService, 'signAsync'>>;
  let roleRepository: {
    findOne: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
  };
  let patientRepository: {
    createQueryBuilder: jest.Mock;
    findOneBy: jest.Mock;
    count: jest.Mock;
    create: jest.Mock;
    save: jest.Mock;
    manager: { find: jest.Mock; count: jest.Mock };
  };
  let profilesByPhone: PatientOrmEntity[];
  let visitCount: number;
  let permissionRepository: {
    find: jest.Mock;
  };
  let staffRow: { userId: string; isActive: boolean } | null;
  let roleById: Record<string, { id: string; name: string }>;
  let mockDataSource: DataSource;

  beforeEach(() => {
    process.env.GOOGLE_MAILER_CLIENT_ID = googleClientId;
    usersDb = new Map();
    patientsByEmail = [];
    profilesByPhone = [];
    visitCount = 0;

    mockUserRepository = {
      findByEmail: jest.fn(async (email: string) => {
        for (const user of usersDb.values()) {
          if (user.email === email) {
            return user;
          }
        }
        return null;
      }),
      findByUsername: jest.fn(),
      findByLoginIdentity: jest.fn(),
      findById: jest.fn(),
      save: jest.fn(async (user: User) => {
        usersDb.set(user.id, user);
        return user;
      }),
    };

    mockJwtService = {
      signAsync: jest.fn(async (payload: { sub: string }, options?: { expiresIn?: string }) => {
        return `token-${payload.sub}-${options?.expiresIn ?? 'default'}`;
      }),
    };

    roleRepository = {
      findOne: jest.fn(async () => null),
      create: jest.fn((data: Partial<RoleOrmEntity>) => ({
        id: 'patient-role-id',
        users: [],
        ...data,
      })),
      save: jest.fn(async (role: RoleOrmEntity) => role),
    };

    patientRepository = {
      createQueryBuilder: jest.fn(() => ({
        where: jest.fn().mockReturnThis(),
        orderBy: jest.fn().mockReturnThis(),
        getMany: jest.fn(async () => patientsByEmail),
      })),
      findOneBy: jest.fn(async () => null),
      count: jest.fn(async () => 0),
      create: jest.fn((data: Partial<PatientOrmEntity>) => ({
        id: 'patient-id',
        createdAt: new Date('2026-06-25T00:00:00.000Z'),
        updatedAt: new Date('2026-06-25T00:00:00.000Z'),
        ...data,
      })),
      save: jest.fn(async (patient: PatientOrmEntity) => patient),
      manager: {
        find: jest.fn(async () => profilesByPhone),
        count: jest.fn(async () => visitCount),
      },
    };

    permissionRepository = {
      find: jest.fn(async () => []),
    };

    staffRow = null;
    roleById = {};
    mockDataSource = {
      manager: {
        getRepository: jest.fn(() => ({ findOneBy: jest.fn(async ({ id }: { id: string }) => roleById[id] ?? null) })),
      },
      getRepository: jest.fn((entity: unknown) => {
        if (entity === RoleOrmEntity) {
          return roleRepository;
        }
        if (entity === PatientOrmEntity) {
          return patientRepository;
        }
        if (entity === PermissionOrmEntity) {
          return permissionRepository;
        }
        if (entity === StaffOrmEntity) {
          return {
            findOneBy: jest.fn(async () => staffRow),
          };
        }
        throw new Error('Unexpected repository');
      }),
    } as unknown as DataSource;

    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        aud: googleClientId,
        email: 'Patient@Example.com',
        email_verified: 'true',
        exp: String(Math.floor(Date.now() / 1000) + 3600),
        iss: 'https://accounts.google.com',
        name: 'Nguyen Van Patient',
        picture: 'https://example.com/avatar.png',
        sub: 'google-subject-001',
      }),
    }));
  });

  afterEach(() => {
    (global as any).fetch = originalFetch;
    if (originalGoogleMailerClientId === undefined) {
      delete process.env.GOOGLE_MAILER_CLIENT_ID;
    } else {
      process.env.GOOGLE_MAILER_CLIENT_ID = originalGoogleMailerClientId;
    }
    jest.clearAllMocks();
  });

  function createUseCase(): GoogleLoginUseCase {
    return new GoogleLoginUseCase(
      mockUserRepository,
      mockJwtService as unknown as JwtService,
      mockDataSource
    );
  }

  it('creates a patient user and auto patient profile on first Google login', async () => {
    const result = await createUseCase().execute({ idToken: 'valid-google-id-token' });

    expect(result.accessToken).toContain('15m');
    expect(result.refreshToken).toContain('7d');
    expect(result.isNewUser).toBe(true);
    expect(result.isNewPatientProfile).toBe(true);
    expect(result.profileRequiresCompletion).toBe(true);
    expect(result.user?.email).toBe('patient@example.com');
    expect(result.patients).toHaveLength(1);
    expect(result.patients[0]).toMatchObject({
      id: 'patient-id',
      email: 'patient@example.com',
      fullName: 'Nguyen Van Patient',
      avatarUrl: 'https://example.com/avatar.png',
    });
    expect(roleRepository.save).toHaveBeenCalled();
    expect(patientRepository.save).toHaveBeenCalled();
    expect(mockUserRepository.save).toHaveBeenCalledTimes(2);
  });

  it('rejects Google tokens from an unexpected audience', async () => {
    (global as any).fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({
        aud: 'other-client.apps.googleusercontent.com',
        email: 'patient@example.com',
        email_verified: 'true',
        exp: String(Math.floor(Date.now() / 1000) + 3600),
        iss: 'https://accounts.google.com',
        sub: 'google-subject-001',
      }),
    }));

    await expect(createUseCase().execute({ idToken: 'wrong-audience-token' })).rejects.toThrow(
      UnauthorizedException
    );
    expect(mockUserRepository.save).not.toHaveBeenCalled();
    expect(patientRepository.save).not.toHaveBeenCalled();
  });

  it('reuses existing user and patient profile by Google email', async () => {
    const existingUser = User.create(
      'existing-user-id',
      'patient@example.com',
      null,
      'hash',
      'patient-role-id'
    );
    usersDb.set(existingUser.id, existingUser);
    patientsByEmail = [
      {
        id: 'existing-patient-id',
        patientCode: 'BN-2026-0007',
        fullName: 'Existing Patient',
        dob: '1995-01-01',
        gender: 'FEMALE',
        phone: '0909000000',
        email: 'patient@example.com',
        address: null,
        cccd: null,
        guardianName: null,
        guardianPhone: null,
        guardianRelation: null,
        avatarUrl: null,
        createdAt: new Date('2026-06-24T00:00:00.000Z'),
        updatedAt: new Date('2026-06-24T00:00:00.000Z'),
      } as PatientOrmEntity,
    ];

    const result = await createUseCase().execute({ idToken: 'valid-google-id-token' });

    expect(result.isNewUser).toBe(false);
    expect(result.isNewPatientProfile).toBe(false);
    expect(result.profileRequiresCompletion).toBe(false);
    expect(result.activePatientId).toBe('existing-patient-id');
    expect(patientRepository.save).not.toHaveBeenCalled();
    expect(roleRepository.save).not.toHaveBeenCalled();
  });

  it('refuses Google sign-in for a staff account (staff use username only)', async () => {
    const staffUser = User.create('staff-user-id', 'patient@example.com', 'bs.nam', 'hash', 'doctor-role-id');
    usersDb.set(staffUser.id, staffUser);
    staffRow = { userId: staffUser.id, isActive: true };

    await expect(createUseCase().execute({ idToken: 'valid-google-id-token' })).rejects.toThrow('không dùng email');
    expect(patientRepository.save).not.toHaveBeenCalled();
  });

  it('refuses Google sign-in for an admin account without staff profile', async () => {
    const adminUser = User.create('admin-user-id', 'patient@example.com', 'admin', 'hash', 'admin-role-id');
    usersDb.set(adminUser.id, adminUser);
    roleById['admin-role-id'] = { id: 'admin-role-id', name: 'ADMIN' };

    await expect(createUseCase().execute({ idToken: 'valid-google-id-token' })).rejects.toThrow('không dùng email');
  });

  describe('linking an existing profile by phone', () => {
    const phoneProfile = () =>
      ({
        id: 'clinic-patient-id',
        patientCode: 'BN-2026-0003',
        fullName: 'Benh Nhan Cu',
        dob: '1980-01-01',
        gender: 'MALE',
        phone: '0912000111',
        email: null,
        avatarUrl: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      }) as unknown as PatientOrmEntity;

    it('does NOT hand over a profile that already has visits to whoever claims the phone', async () => {
      profilesByPhone = [phoneProfile()];
      visitCount = 2;

      const result = await createUseCase().execute({ idToken: 'valid-google-id-token', phone: '0912000111' });

      expect(result.patients[0].id).toBe('patient-id'); // hồ sơ mới, không phải bệnh án cũ
      expect(result.isNewPatientProfile).toBe(true);
      expect(patientRepository.save).not.toHaveBeenCalledWith(expect.objectContaining({ id: 'clinic-patient-id' }));
    });

    it('links a booking-only profile (no visits yet) to the Google account', async () => {
      profilesByPhone = [phoneProfile()];
      visitCount = 0;

      const result = await createUseCase().execute({ idToken: 'valid-google-id-token', phone: '0912000111' });

      expect(result.patients[0].id).toBe('clinic-patient-id');
      expect(result.patients[0].email).toBe('patient@example.com');
    });
  });

  describe('vai trò PATIENT khi đăng nhập Google', () => {
    const perm = (name: string) => ({ id: `perm-${name}`, name });
    const STANDARD = [
      'branch:read', 'specialty:read', 'service:read', 'staff:read',
      'patient:read', 'patient:write', 'appointment:read', 'appointment:write', 'visit:read', 'emr:read',
    ];

    it('không ghi đè vai trò PATIENT đã đủ quyền chuẩn (không cần org:read/org:write)', async () => {
      roleRepository.findOne.mockResolvedValue({ id: 'patient-role-id', name: 'PATIENT', permissions: STANDARD.map(perm) });
      await (createUseCase() as any).ensurePatientRole();
      expect(roleRepository.save).not.toHaveBeenCalled();
    });

    it('bổ sung quyền thiếu, gỡ org:read/org:write và giữ các quyền khác (sửa lỗi bệnh nhân mất quyền 403)', async () => {
      // trạng thái lỗi trên DB: bị ghi đè bằng danh sách cũ
      roleRepository.findOne.mockResolvedValue({
        id: 'patient-role-id',
        name: 'PATIENT',
        permissions: ['branch:read', 'specialty:read', 'service:read', 'staff:read', 'org:read', 'org:write'].map(perm),
      });
      permissionRepository.find.mockImplementation(async ({ where }: { where: Array<{ name: string }> }) => where.map((w) => perm(w.name)));
      roleRepository.save.mockImplementation(async (role: any) => role);

      const role = await (createUseCase() as any).ensurePatientRole();
      const names = role.permissions.map((p: { name: string }) => p.name).sort();
      expect(names).toEqual([...STANDARD].sort());
    });
  });
});
