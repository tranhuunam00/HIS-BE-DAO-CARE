/* eslint-disable @typescript-eslint/require-await */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { FakeCareRepository, FakeClock } from './fake-care.repository';
import {
  CancelProfileChangeUseCase,
  GetMyStaffProfileUseCase,
  ListProfileChangesUseCase,
  ReviewProfileChangeUseCase,
  SubmitProfileChangeUseCase,
  UpdateMyStaffProfileUseCase,
} from '../staff-profile.use-cases';
import type {
  IStaffProfileRepository,
  NewProfileRequest,
  ProfileRequestReview,
} from '../../../domain/repositories/staff-profile.repository.interface';
import type {
  AcademicPayload,
  LicensePayload,
  ProfileChangeRequest,
  SelfProfilePatch,
  SpecialtyPayload,
  StaffSelfProfile,
} from '../../../domain/entities/staff-profile.models';
import {
  licenseExpiry,
  professionalPrefix,
} from '../../../domain/policies/staff-profile.policies';

class FakeStaffProfileRepository implements IStaffProfileRepository {
  profiles = new Map<string, StaffSelfProfile>();
  users = new Map<string, string>();
  requests: ProfileChangeRequest[] = [];
  private seq = 0;

  add(userId: string, staffId: string, licenseNo?: string) {
    this.users.set(userId, staffId);
    this.profiles.set(staffId, {
      id: staffId,
      userId,
      staffCode: `NV-${staffId}`,
      fullName: 'Nguyễn Thu Hà',
      dateOfBirth: '1985-01-01',
      gender: 'FEMALE',
      title: 'DOCTOR',
      phone: '0900000000',
      email: null,
      address: null,
      nickname: null,
      avatarUrl: null,
      academicTitle: null,
      degree: 'BS',
      updatedAt: new Date(),
      certificate: licenseNo
        ? {
            certificateNumber: licenseNo,
            issuedDate: '2020-01-01',
            expiryDate: null,
            issuedBy: 'Sở Y tế Hà Nội',
            scopeOfPractice: 'Đa khoa',
            signatureScanUrl: null,
          }
        : null,
      assignments: [],
      public: {
        bio: null,
        languages: [],
        expertise: [],
        practiceSinceYear: null,
        isAcceptingFamilies: true,
        familyCapacity: null,
        specialtyLevel: null,
        trainingInstitution: null,
        graduationYear: null,
        specialtyGroup: null,
        focusAreas: [],
        otherWorkplaces: [],
      },
    });
  }
  async findStaffIdByUserId(userId: string) {
    return this.users.get(userId) ?? null;
  }
  async getProfile(staffId: string) {
    return this.profiles.get(staffId) ?? null;
  }
  async updateSelf(staffId: string, patch: SelfProfilePatch) {
    const p = this.profiles.get(staffId)!;
    const {
      bio,
      languages,
      expertise,
      practiceSinceYear,
      isAcceptingFamilies,
      otherWorkplaces,
      ...rest
    } = patch;
    Object.assign(p, rest);
    Object.assign(
      p.public,
      Object.fromEntries(
        Object.entries({
          bio,
          languages,
          expertise,
          practiceSinceYear,
          isAcceptingFamilies,
          otherWorkplaces,
        }).filter(([, v]) => v !== undefined),
      ),
    );
  }
  async listRequests(f: { staffId?: string; status?: string }) {
    return this.requests
      .filter(
        (r) =>
          (!f.staffId || r.staffId === f.staffId) &&
          (!f.status || r.status === f.status),
      )
      .reverse();
  }
  async getRequest(id: string) {
    return this.requests.find((r) => r.id === id) ?? null;
  }
  async createRequest(i: NewProfileRequest) {
    const r: ProfileChangeRequest = {
      id: `req-${++this.seq}`,
      ...i,
      status: 'PENDING',
      reviewedById: null,
      reviewedByName: null,
      reviewedAt: null,
      reviewNote: null,
    };
    this.requests.push(r);
    return r;
  }
  async updateRequest(id: string, review: ProfileRequestReview) {
    Object.assign(this.requests.find((r) => r.id === id)!, review);
  }
  async applyAcademic(staffId: string, p: AcademicPayload) {
    const s = this.profiles.get(staffId)!;
    s.academicTitle = p.academicTitle;
    s.degree = p.degree;
    s.public.specialtyLevel = p.specialtyLevel;
  }
  async applySpecialty(staffId: string, p: SpecialtyPayload) {
    const s = this.profiles.get(staffId)!;
    s.public.specialtyGroup = p.specialtyGroup;
    s.public.focusAreas = p.focusAreas;
  }
  async applyLicense(
    staffId: string,
    p: LicensePayload & { expiryDate: string | null },
  ) {
    this.profiles.get(staffId)!.certificate = { ...p, signatureScanUrl: null };
  }
  async isLicenseNumberTaken(n: string, except: string) {
    return [...this.profiles.values()].some(
      (p) => p.id !== except && p.certificate?.certificateNumber === n,
    );
  }
}

describe('Hồ sơ cá nhân nhân viên', () => {
  const doctor = { sub: 'u-doc', roleName: 'DOCTOR' };
  const hr = { sub: 'u-hr', roleName: 'ADMIN' };
  let repo: FakeStaffProfileRepository;
  let care: FakeCareRepository;
  let clock: FakeClock;
  let get: GetMyStaffProfileUseCase;
  let update: UpdateMyStaffProfileUseCase;
  let submit: SubmitProfileChangeUseCase;
  let review: ReviewProfileChangeUseCase;

  beforeEach(() => {
    repo = new FakeStaffProfileRepository();
    repo.add('u-doc', 's-doc', 'GP-001');
    repo.add('u-other', 's-other', 'GP-999');
    care = new FakeCareRepository();
    care.staff.push({
      id: 's-hr',
      userId: 'u-hr',
      fullName: 'Phạm Lan',
      title: null,
    } as never);
    clock = new FakeClock();
    get = new GetMyStaffProfileUseCase(repo);
    update = new UpdateMyStaffProfileUseCase(repo, clock, get);
    submit = new SubmitProfileChangeUseCase(repo, clock);
    review = new ReviewProfileChangeUseCase(repo, care, clock);
  });

  it('tài khoản không gắn nhân viên (bệnh nhân) bị chặn', async () => {
    await expect(get.execute({ sub: 'u-patient' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('bác sĩ tự cập nhật ngay ảnh đại diện, tiểu sử, liên hệ và có nhật ký', async () => {
    const res = await update.execute(doctor, {
      avatarUrl: 'https://cdn/avatar.png',
      bio: 'Hơn 10 năm y học gia đình',
      phone: '0912345678',
      otherWorkplaces: [{ name: 'BV Bạch Mai', role: 'Ngoài giờ' }],
    });
    expect(res.avatarUrl).toBe('https://cdn/avatar.png');
    expect(res.public.bio).toBe('Hơn 10 năm y học gia đình');
    expect(res.phone).toBe('0912345678');
    expect(res.public.otherWorkplaces).toHaveLength(1);
    expect(res.history[0]).toMatchObject({
      section: 'SELF',
      status: 'APPROVED',
    });
    expect(Object.keys(res.history[0].payload)).toEqual([
      'avatarUrl',
      'bio',
      'phone',
      'otherWorkplaces',
    ]);
  });

  it('patch rỗng bị từ chối', async () => {
    await expect(update.execute(doctor, {})).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('học hàm/học vị chờ duyệt, thông tin cũ vẫn dùng tới khi duyệt', async () => {
    const req = await submit.execute(doctor, 'ACADEMIC', {
      academicTitle: null,
      degree: 'ThS',
      specialtyLevel: 'CKI',
      trainingInstitution: 'ĐH Y Hà Nội',
      graduationYear: 2010,
    });
    expect(req.status).toBe('PENDING');
    expect(req.previous).toMatchObject({ degree: 'BS' });
    expect((await get.execute(doctor)).degree).toBe('BS');

    const done = await review.execute(hr, req.id, true, 'Đã đối chiếu');
    expect(done).toMatchObject({
      status: 'APPROVED',
      reviewedByName: 'Phạm Lan',
    });
    const p = await get.execute(doctor);
    expect(p.degree).toBe('ThS');
    expect(
      professionalPrefix({
        ...p,
        specialtyLevel: p.public.specialtyLevel,
        isDoctor: true,
      }),
    ).toBe('ThS.BS.CKI');
    expect(
      professionalPrefix({
        academicTitle: 'PGS',
        degree: 'TS',
        isDoctor: true,
      }),
    ).toBe('PGS.TS.BS');
    expect(
      professionalPrefix({
        degree: 'BS',
        specialtyLevel: 'CKII',
        isDoctor: true,
      }),
    ).toBe('BS.CKII');
  });

  it('gửi lại cùng mục thì yêu cầu cũ bị thay; giá trị không đổi bị từ chối', async () => {
    const a = await submit.execute(doctor, 'SPECIALTY', {
      specialtyGroup: 'Y học gia đình',
      focusAreas: ['Chăm sóc tại nhà'],
    });
    await submit.execute(doctor, 'SPECIALTY', {
      specialtyGroup: 'Y học gia đình',
      focusAreas: ['Chăm sóc người cao tuổi'],
    });
    expect((await repo.getRequest(a.id))!.status).toBe('CANCELLED');
    expect((await get.execute(doctor)).pendingRequests).toHaveLength(1);
    await expect(
      submit.execute(doctor, 'ACADEMIC', {
        academicTitle: null,
        degree: 'BS',
        specialtyLevel: null,
        trainingInstitution: null,
        graduationYear: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('chuyên khoa sâu tối đa 3 và phải thuộc danh mục', async () => {
    await expect(
      submit.execute(doctor, 'SPECIALTY', {
        specialtyGroup: 'Y học gia đình',
        focusAreas: [
          'Bệnh mạn tính không lây',
          'Chăm sóc người cao tuổi',
          'Sức khỏe trẻ em',
          'Sức khỏe phụ nữ',
        ],
      }),
    ).rejects.toThrow('tối đa 3');
    await expect(
      submit.execute(doctor, 'SPECIALTY', {
        specialtyGroup: 'Không có',
        focusAreas: [],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('giấy phép: trùng số với người khác bị chặn; duyệt thì tính hạn 5 năm', async () => {
    await expect(
      submit.execute(doctor, 'LICENSE', {
        certificateNumber: 'GP-999',
        issuedDate: '2024-06-12',
        issuedBy: 'Sở Y tế',
        scopeOfPractice: 'Đa khoa',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
    const req = await submit.execute(doctor, 'LICENSE', {
      certificateNumber: 'GP-002',
      issuedDate: '2024-06-12',
      issuedBy: 'Sở Y tế',
      scopeOfPractice: 'Đa khoa',
    });
    await review.execute(hr, req.id, true);
    expect((await get.execute(doctor)).certificate).toMatchObject({
      certificateNumber: 'GP-002',
      expiryDate: '2029-06-12',
    });
    await expect(review.execute(hr, req.id, false)).rejects.toBeInstanceOf(
      ConflictException,
    );
  });

  it('từ chối không áp dụng; chỉ người gửi được huỷ; Nhân sự không thấy nhật ký SELF', async () => {
    const req = await submit.execute(doctor, 'SPECIALTY', {
      specialtyGroup: 'Nội khoa',
      focusAreas: [],
    });
    await expect(
      new CancelProfileChangeUseCase(repo, clock).execute(
        { sub: 'u-other' },
        req.id,
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    await review.execute(hr, req.id, false, 'Thiếu văn bằng');
    expect((await get.execute(doctor)).public.specialtyGroup).toBeNull();
    await update.execute(doctor, { bio: 'x' });
    const list = await new ListProfileChangesUseCase(repo).execute();
    expect(list.every((r) => r.section !== 'SELF')).toBe(true);
  });

  it('hạn giấy phép: trước 2024 không thời hạn', () => {
    expect(licenseExpiry('2019-05-01')).toBeNull();
    expect(licenseExpiry('2024-01-01')).toBe('2029-01-01');
  });
});
