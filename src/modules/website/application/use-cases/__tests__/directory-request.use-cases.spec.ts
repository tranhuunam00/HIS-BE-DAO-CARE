import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  GetPublicDoctorUseCase,
  GetWebsiteStatsUseCase,
  ListPublicBranchesUseCase,
  ListPublicDoctorsUseCase,
  provinceKey,
} from '../directory.use-cases';
import {
  CreateRegistrationUseCase,
  CreateSupportRequestUseCase,
  ListRegistrationsUseCase,
  ListSupportRequestsUseCase,
  UpdateRegistrationUseCase,
  UpdateSupportRequestUseCase,
} from '../request.use-cases';
import {
  FakeWebsiteRepository,
  makeBranch,
  makeDoctor,
  makePackage,
} from './fake-website.repository';

// 10:15 giờ Việt Nam ngày 17/12/2026
const NOW = new Date('2026-12-17T03:15:00Z');

describe('website directory use cases', () => {
  let repo: FakeWebsiteRepository;
  beforeEach(() => {
    repo = new FakeWebsiteRepository();
  });

  it('builds doctors from real staff, profiles, households, visits and schedules', async () => {
    const branch = makeBranch({ name: 'CN A' });
    const doc = makeDoctor({
      assignments: [
        {
          branchId: branch.id,
          branchName: 'CN A',
          specialtyId: null,
          specialtyName: null,
          isPrimary: true,
        },
      ],
    });
    const hidden = makeDoctor();
    repo.staff = [doc, hidden];
    repo.staffProfiles = [
      {
        staffId: doc.id,
        bio: 'Bio',
        languages: ['Việt'],
        expertise: ['THA'],
        practiceSinceYear: 2010,
        familyCapacity: 2,
        isAcceptingFamilies: true,
        isListed: true,
      },
      {
        staffId: hidden.id,
        bio: null,
        languages: [],
        expertise: [],
        practiceSinceYear: null,
        familyCapacity: null,
        isAcceptingFamilies: true,
        isListed: false,
      },
    ];
    repo.visits = { [doc.id]: [1, 3] };
    repo.schedules = [
      {
        staffId: doc.id,
        branchId: branch.id,
        branchName: 'CN A',
        dayOfWeek: 'Monday',
        shiftName: 'Chiều',
        startTime: '13:30',
        endTime: '17:30',
      },
      {
        staffId: doc.id,
        branchId: branch.id,
        branchName: 'CN A',
        dayOfWeek: 'Monday',
        shiftName: 'Sáng',
        startTime: '07:30',
        endTime: '11:30',
      },
    ];
    repo.registrations = [
      {
        id: 'r1',
        code: 'DK1',
        packageId: 'p',
        packageName: null,
        doctorId: doc.id,
        doctorName: null,
        branchId: null,
        branchName: null,
        memberCount: 1,
        fullName: 'A',
        phone: '0900000000',
        note: null,
        userId: null,
        quotedAmount: null,
        status: 'ACTIVE',
        handledBy: null,
        staffNote: null,
        activatedAt: null,
        createdAt: NOW,
      },
      {
        id: 'r2',
        code: 'DK2',
        packageId: 'p',
        packageName: null,
        doctorId: doc.id,
        doctorName: null,
        branchId: null,
        branchName: null,
        memberCount: 1,
        fullName: 'B',
        phone: '0900000000',
        note: null,
        userId: null,
        quotedAmount: null,
        status: 'ACTIVE',
        handledBy: null,
        staffNote: null,
        activatedAt: null,
        createdAt: NOW,
      },
    ];
    const list = await new ListPublicDoctorsUseCase(repo).execute(NOW);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: doc.id,
      yearsOfExperience: 16,
      activeHouseholds: 2,
      familyCapacity: 2,
      acceptingFamilies: false,
      retentionPercent: 50,
      completedVisits: 4,
    });
    expect(list[0].weeklySchedule[0].shifts.map((s) => s.shiftName)).toEqual([
      'Sáng',
      'Chiều',
    ]);
    await expect(
      new GetPublicDoctorUseCase(repo).execute(doc.id, NOW),
    ).resolves.toMatchObject({ id: doc.id });
    await expect(
      new GetPublicDoctorUseCase(repo).execute(hidden.id, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      new GetPublicDoctorUseCase(repo).execute('missing', NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('computes branch live status from real appointments and waiting visits', async () => {
    const a = makeBranch({ openTime: '08:00', closeTime: '12:00' });
    const b = makeBranch({ openTime: '13:00', closeTime: '17:00' });
    repo.branches = [a, b];
    repo.staff = [
      makeDoctor({
        assignments: [
          {
            branchId: a.id,
            branchName: null,
            specialtyId: null,
            specialtyName: null,
            isPrimary: true,
          },
        ],
      }),
    ];
    repo.booked = { [a.id]: { '10:30': 1 } };
    repo.waiting = { [a.id]: 6 };
    repo.branchProfiles = [
      {
        branchId: a.id,
        region: 'NORTH',
        serviceArea: 'Gộp X',
        latitude: 21,
        longitude: 105,
      },
    ];
    const [ra, rb] = await new ListPublicBranchesUseCase(repo).execute(NOW);
    // 10:15 → còn 10:30, 11:00, 11:30; 10:30 đã đủ (1 bác sĩ)
    expect(ra).toMatchObject({
      region: 'NORTH',
      doctorCount: 1,
      freeSlotsToday: 2,
      waitingCount: 6,
      liveStatus: 'BUSY',
    });
    expect(rb).toMatchObject({
      liveStatus: 'CLOSED',
      freeSlotsToday: 8,
      region: null,
    });
  });

  it('summarises stats from real branches, doctors, households and partners', async () => {
    repo.branches = [
      makeBranch({
        province: 'TP. Hồ Chí Minh',
        openTime: '07:00',
        closeTime: '20:00',
      }),
      makeBranch({
        province: 'Ho Chi Minh',
        openTime: '08:00',
        closeTime: '21:30',
      }),
      makeBranch({ province: null }),
    ];
    const listed = makeDoctor();
    const hidden = makeDoctor();
    repo.staff = [listed, hidden];
    repo.staffProfiles = [
      {
        staffId: hidden.id,
        bio: null,
        languages: [],
        expertise: [],
        practiceSinceYear: null,
        familyCapacity: null,
        isAcceptingFamilies: true,
        isListed: false,
      },
    ];
    const stats = await new GetWebsiteStatsUseCase(repo).execute();
    expect(stats).toEqual({
      branches: 3,
      provinces: 1,
      doctors: 1,
      households: 0,
      partners: 0,
      earliestOpen: '07:00',
      latestClose: '21:30',
    });
    expect(provinceKey('Thành phố Hà Nội')).toBe('ha noi');
  });

  it('returns null hours when there are no branches', async () => {
    const stats = await new GetWebsiteStatsUseCase(repo).execute();
    expect(stats).toMatchObject({
      branches: 0,
      earliestOpen: null,
      latestClose: null,
    });
  });
});

describe('website request use cases', () => {
  let repo: FakeWebsiteRepository;
  beforeEach(() => {
    repo = new FakeWebsiteRepository();
  });

  const reg = (packageId: string, over = {}) => ({
    packageId,
    memberCount: 2,
    fullName: ' Nguyễn A ',
    phone: '0912 345 678',
    ...over,
  });

  it('creates a registration with a daily code and a quote', async () => {
    const pkg = makePackage({
      priceAmount: 1000,
      extraMemberPrice: 100,
      baseMembers: 1,
      maxMembers: 4,
    });
    repo.packages = [pkg];
    const receipt = await new CreateRegistrationUseCase(repo).execute(
      reg(pkg.id, { note: ' gọi chiều ' }),
      'user-1',
      NOW,
    );
    expect(receipt).toEqual({
      code: 'DK261217-0001',
      packageName: pkg.name,
      memberCount: 2,
      quotedAmount: 1100,
      paymentMethod: null,
      status: 'NEW',
    });
    expect(repo.registrations[0]).toMatchObject({
      fullName: 'Nguyễn A',
      phone: '0912345678',
      note: 'gọi chiều',
      userId: 'user-1',
    });
  });

  it('stores chosen paymentMethod when registering a package', async () => {
    const pkg = makePackage({ priceAmount: 2000, baseMembers: 1, maxMembers: 4 });
    repo.packages = [pkg];
    const receipt = await new CreateRegistrationUseCase(repo).execute(
      reg(pkg.id, { paymentMethod: 'VNPAY' }),
      'user-1',
      NOW,
    );
    expect(receipt.paymentMethod).toBe('VNPAY');
    expect(repo.registrations[0].paymentMethod).toBe('VNPAY');
  });

  it('rejects bad phones, missing/inactive packages and too many members', async () => {
    const uc = new CreateRegistrationUseCase(repo);
    const pkg = makePackage({ maxMembers: 1 });
    const off = makePackage({ isActive: false });
    repo.packages = [pkg, off];
    await expect(
      uc.execute(reg(pkg.id, { phone: '123' }), null, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(uc.execute(reg('missing'), null, NOW)).rejects.toBeInstanceOf(
      NotFoundException,
    );
    await expect(uc.execute(reg(off.id), null, NOW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(uc.execute(reg(pkg.id), null, NOW)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('checks the chosen doctor and branch', async () => {
    const uc = new CreateRegistrationUseCase(repo);
    const pkg = makePackage();
    const doc = makeDoctor();
    const nurse = makeDoctor({ title: 'NURSE' });
    repo.packages = [pkg];
    repo.staff = [doc, nurse];
    repo.staffProfiles = [
      {
        staffId: doc.id,
        bio: null,
        languages: [],
        expertise: [],
        practiceSinceYear: null,
        familyCapacity: 0,
        isAcceptingFamilies: true,
        isListed: true,
      },
    ];
    await expect(
      uc.execute(reg(pkg.id, { doctorId: nurse.id }), null, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(
      uc.execute(reg(pkg.id, { doctorId: doc.id }), null, NOW),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      uc.execute(reg(pkg.id, { branchId: 'missing' }), null, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
    const branch = makeBranch();
    repo.branches = [branch];
    await expect(
      uc.execute(reg(pkg.id, { branchId: branch.id }), null, NOW),
    ).resolves.toMatchObject({ status: 'NEW' });
  });

  it('activates a registration once and blocks doctors at capacity', async () => {
    const pkg = makePackage();
    const doc = makeDoctor();
    repo.packages = [pkg];
    repo.staff = [doc];
    repo.staffProfiles = [
      {
        staffId: doc.id,
        bio: null,
        languages: [],
        expertise: [],
        practiceSinceYear: null,
        familyCapacity: 1,
        isAcceptingFamilies: true,
        isListed: true,
      },
    ];
    const create = new CreateRegistrationUseCase(repo);
    await create.execute(reg(pkg.id), null, NOW);
    await create.execute(reg(pkg.id), null, NOW);
    const [r1, r2] = repo.registrations;
    const update = new UpdateRegistrationUseCase(repo);
    const active = await update.execute(
      r1.id,
      { status: 'ACTIVE', doctorId: doc.id, staffNote: ' đã gọi ' },
      'staff-1',
      NOW,
    );
    expect(active).toMatchObject({
      status: 'ACTIVE',
      doctorId: doc.id,
      staffNote: 'đã gọi',
      activatedAt: NOW,
    });
    await expect(
      update.execute(
        r2.id,
        { status: 'ACTIVE', doctorId: doc.id },
        'staff-1',
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const contacted = await update.execute(
      r2.id,
      { status: 'CONTACTED' },
      'staff-1',
      NOW,
    );
    expect(contacted.status).toBe('CONTACTED');
    expect(
      await new ListRegistrationsUseCase(repo).execute({ status: 'ACTIVE' }),
    ).toHaveLength(1);
    await expect(
      update.execute('missing', {}, null, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('creates, lists and resolves support requests', async () => {
    await expect(
      new CreateSupportRequestUseCase(repo).execute(
        { fullName: 'A', phone: 'abc', topic: 'OTHER', content: 'x' },
        null,
        NOW,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    const receipt = await new CreateSupportRequestUseCase(repo).execute(
      {
        fullName: ' A ',
        phone: '0912345678',
        topic: 'PARTNERSHIP',
        content: ' Hợp tác ',
      },
      null,
      NOW,
    );
    expect(receipt).toEqual({ code: 'HT261217-0001', status: 'NEW' });
    const [s] = await new ListSupportRequestsUseCase(repo).execute({
      topic: 'PARTNERSHIP',
    });
    const update = new UpdateSupportRequestUseCase(repo);
    const resolved = await update.execute(
      s.id,
      { status: 'RESOLVED', staffNote: 'ok' },
      'staff',
      NOW,
    );
    expect(resolved).toMatchObject({
      status: 'RESOLVED',
      resolvedAt: NOW,
      staffNote: 'ok',
    });
    const reopened = await update.execute(
      s.id,
      { status: 'IN_PROGRESS' },
      'staff',
      NOW,
    );
    expect(reopened.resolvedAt).toBeNull();
    await expect(
      update.execute('missing', {}, null, NOW),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('exposes doctor fiveStarRate and stores registration paymentMethod & householdId', async () => {
    const doc = makeDoctor();
    repo.staff = [doc];
    repo.staffProfiles = [
      {
        staffId: doc.id,
        bio: 'Bác sĩ gia đình',
        languages: ['Tiếng Việt'],
        expertise: ['Nội tổng quát'],
        practiceSinceYear: 2015,
        familyCapacity: 50,
        fiveStarRate: 98.5,
        isAcceptingFamilies: true,
        isListed: true,
      },
    ];
    const [d] = await new ListPublicDoctorsUseCase(repo).execute(NOW);
    expect(d.fiveStarRate).toBe(98.5);

    const pkg = makePackage();
    repo.packages = [pkg];
    await new CreateRegistrationUseCase(repo).execute(
      reg(pkg.id, { paymentMethod: 'VNPAY', householdId: 'hh-123' }),
      'user-1',
      NOW,
    );
    expect(repo.registrations[0]).toMatchObject({
      paymentMethod: 'VNPAY',
      householdId: 'hh-123',
    });
  });
});
