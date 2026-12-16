import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  PROFILE_MESSAGES,
  PROFILE_REQUEST_STATUS,
  PROFILE_SECTION,
  type ProfileRequestStatus,
} from '../../domain/constants/staff-profile.constants';
import type {
  AcademicPayload,
  LicensePayload,
  ProfileChangeRequest,
  SelfProfilePatch,
  SpecialtyPayload,
  StaffSelfProfile,
} from '../../domain/entities/staff-profile.models';
import {
  ICareClockToken,
  ICareRepositoryToken,
  type ICareClock,
  type ICareRepository,
} from '../../domain/repositories/care.repository.interface';
import {
  IStaffProfileRepositoryToken,
  type IStaffProfileRepository,
} from '../../domain/repositories/staff-profile.repository.interface';
import {
  invalidAcademic,
  invalidSpecialty,
  licenseExpiry,
  samePayload,
} from '../../domain/policies/staff-profile.policies';
import { staffDisplayName } from '../../domain/policies/care.policies';
import type { CareUser } from './care.context';

export interface MyProfileView extends StaffSelfProfile {
  pendingRequests: ProfileChangeRequest[];
  history: ProfileChangeRequest[];
}

const HISTORY_LIMIT = 20;

/** Lấy staffId của người đang đăng nhập; tài khoản không gắn nhân viên thì chặn. */
async function myStaffId(
  repo: IStaffProfileRepository,
  user: CareUser,
): Promise<string> {
  const id = await repo.findStaffIdByUserId(user.sub);
  if (!id) throw new ForbiddenException(PROFILE_MESSAGES.STAFF_NOT_FOUND);
  return id;
}

/** Giá trị hiện tại của một mục cần duyệt (để lưu "trước khi đổi" vào nhật ký). */
function currentOf(
  p: StaffSelfProfile,
  section: string,
): AcademicPayload | SpecialtyPayload | LicensePayload | null {
  if (section === PROFILE_SECTION.ACADEMIC)
    return {
      academicTitle: p.academicTitle,
      degree: p.degree,
      specialtyLevel: p.public.specialtyLevel,
      trainingInstitution: p.public.trainingInstitution,
      graduationYear: p.public.graduationYear,
    };
  if (section === PROFILE_SECTION.SPECIALTY)
    return {
      specialtyGroup: p.public.specialtyGroup ?? '',
      focusAreas: p.public.focusAreas,
    };
  return p.certificate
    ? {
        certificateNumber: p.certificate.certificateNumber,
        issuedDate: p.certificate.issuedDate,
        issuedBy: p.certificate.issuedBy,
        scopeOfPractice: p.certificate.scopeOfPractice,
      }
    : null;
}

@Injectable()
export class GetMyStaffProfileUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
  ) {}

  async execute(user: CareUser): Promise<MyProfileView> {
    const staffId = await myStaffId(this.repo, user);
    const profile = await this.repo.getProfile(staffId);
    if (!profile) throw new NotFoundException(PROFILE_MESSAGES.STAFF_NOT_FOUND);
    const requests = await this.repo.listRequests({ staffId });
    return {
      ...profile,
      pendingRequests: requests.filter(
        (r) => r.status === PROFILE_REQUEST_STATUS.PENDING,
      ),
      history: requests
        .filter((r) => r.status !== PROFILE_REQUEST_STATUS.PENDING)
        .slice(0, HISTORY_LIMIT),
    };
  }
}

/** Mục 01, 03, ảnh đại diện, giới thiệu: áp dụng ngay và ghi nhật ký. */
@Injectable()
export class UpdateMyStaffProfileUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
    private readonly getProfile: GetMyStaffProfileUseCase,
  ) {}

  async execute(user: CareUser, patch: SelfProfilePatch) {
    const staffId = await myStaffId(this.repo, user);
    const changed = Object.fromEntries(
      Object.entries(patch).filter(([, v]) => v !== undefined),
    ) as SelfProfilePatch;
    if (!Object.keys(changed).length)
      throw new BadRequestException(PROFILE_MESSAGES.NOTHING_CHANGED);
    await this.repo.updateSelf(staffId, changed);
    const now = this.clock.now();
    const log = await this.repo.createRequest({
      staffId,
      section: PROFILE_SECTION.SELF,
      payload: changed,
      previous: null,
      requestedAt: now,
    });
    await this.repo.updateRequest(log.id, {
      status: PROFILE_REQUEST_STATUS.APPROVED,
      reviewedById: null,
      reviewedByName: null,
      reviewedAt: now,
      reviewNote: null,
    });
    return this.getProfile.execute(user);
  }
}

/** Mục 02, 04, 05: gửi duyệt; thông tin cũ vẫn dùng cho tới khi được duyệt. */
@Injectable()
export class SubmitProfileChangeUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    section: string,
    payload: AcademicPayload | SpecialtyPayload | LicensePayload,
  ): Promise<ProfileChangeRequest> {
    const staffId = await myStaffId(this.repo, user);
    const profile = await this.repo.getProfile(staffId);
    if (!profile) throw new NotFoundException(PROFILE_MESSAGES.STAFF_NOT_FOUND);
    const now = this.clock.now();

    if (section === PROFILE_SECTION.ACADEMIC) {
      const bad = invalidAcademic(
        payload as AcademicPayload,
        now.getFullYear(),
      );
      if (bad)
        throw new BadRequestException(
          `${PROFILE_MESSAGES.INVALID_VALUE}: ${bad}`,
        );
    } else if (section === PROFILE_SECTION.SPECIALTY) {
      const bad = invalidSpecialty(payload as SpecialtyPayload);
      if (bad === 'focusLimit')
        throw new BadRequestException(PROFILE_MESSAGES.FOCUS_LIMIT);
      if (bad)
        throw new BadRequestException(
          `${PROFILE_MESSAGES.INVALID_VALUE}: ${bad}`,
        );
    } else if (section === PROFILE_SECTION.LICENSE) {
      const l = payload as LicensePayload;
      if (
        !l.certificateNumber?.trim() ||
        !l.issuedDate ||
        !l.issuedBy?.trim() ||
        !l.scopeOfPractice?.trim()
      )
        throw new BadRequestException(PROFILE_MESSAGES.LICENSE_REQUIRED);
      if (await this.repo.isLicenseNumberTaken(l.certificateNumber, staffId))
        throw new ConflictException(PROFILE_MESSAGES.LICENSE_DUPLICATE);
    } else {
      throw new BadRequestException(PROFILE_MESSAGES.INVALID_VALUE);
    }

    const previous = currentOf(profile, section);
    if (
      samePayload(
        previous as unknown as Record<string, unknown>,
        payload as unknown as Record<string, unknown>,
      )
    )
      throw new BadRequestException(PROFILE_MESSAGES.NOTHING_CHANGED);

    // Mỗi mục chỉ một yêu cầu chờ duyệt: gửi lại thì thay yêu cầu cũ
    const pending = await this.repo.listRequests({
      staffId,
      status: PROFILE_REQUEST_STATUS.PENDING,
    });
    for (const old of pending.filter((r) => r.section === section)) {
      await this.repo.updateRequest(old.id, {
        status: PROFILE_REQUEST_STATUS.CANCELLED,
        reviewedById: null,
        reviewedByName: null,
        reviewedAt: now,
        reviewNote: 'Thay bằng yêu cầu mới',
      });
    }
    return this.repo.createRequest({
      staffId,
      section: section,
      payload,
      previous,
      requestedAt: now,
    });
  }
}

@Injectable()
export class CancelProfileChangeUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, id: string): Promise<void> {
    const staffId = await myStaffId(this.repo, user);
    const req = await this.repo.getRequest(id);
    if (!req) throw new NotFoundException(PROFILE_MESSAGES.REQUEST_NOT_FOUND);
    if (req.staffId !== staffId)
      throw new ForbiddenException(PROFILE_MESSAGES.REQUEST_NOT_OWNER);
    if (req.status !== PROFILE_REQUEST_STATUS.PENDING)
      throw new ConflictException(PROFILE_MESSAGES.REQUEST_NOT_PENDING);
    await this.repo.updateRequest(id, {
      status: PROFILE_REQUEST_STATUS.CANCELLED,
      reviewedById: null,
      reviewedByName: null,
      reviewedAt: this.clock.now(),
      reviewNote: null,
    });
  }
}

/** Phòng Nhân sự: danh sách yêu cầu thay đổi hồ sơ. */
@Injectable()
export class ListProfileChangesUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
  ) {}

  execute(status?: ProfileRequestStatus) {
    return this.repo
      .listRequests({ status })
      .then((list) => list.filter((r) => r.section !== PROFILE_SECTION.SELF));
  }
}

/** Phòng Nhân sự duyệt / từ chối: duyệt thì áp dụng vào hồ sơ nhân viên. */
@Injectable()
export class ReviewProfileChangeUseCase {
  constructor(
    @Inject(IStaffProfileRepositoryToken)
    private readonly repo: IStaffProfileRepository,
    @Inject(ICareRepositoryToken) private readonly care: ICareRepository,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    id: string,
    approve: boolean,
    note?: string | null,
  ): Promise<ProfileChangeRequest> {
    const req = await this.repo.getRequest(id);
    if (!req) throw new NotFoundException(PROFILE_MESSAGES.REQUEST_NOT_FOUND);
    if (req.status !== PROFILE_REQUEST_STATUS.PENDING)
      throw new ConflictException(PROFILE_MESSAGES.REQUEST_NOT_PENDING);

    if (approve) {
      if (req.section === PROFILE_SECTION.ACADEMIC)
        await this.repo.applyAcademic(
          req.staffId,
          req.payload as AcademicPayload,
        );
      else if (req.section === PROFILE_SECTION.SPECIALTY)
        await this.repo.applySpecialty(
          req.staffId,
          req.payload as SpecialtyPayload,
        );
      else if (req.section === PROFILE_SECTION.LICENSE) {
        const l = req.payload as LicensePayload;
        if (
          await this.repo.isLicenseNumberTaken(l.certificateNumber, req.staffId)
        )
          throw new ConflictException(PROFILE_MESSAGES.LICENSE_DUPLICATE);
        await this.repo.applyLicense(req.staffId, {
          ...l,
          expiryDate: licenseExpiry(l.issuedDate),
        });
      }
    }
    const reviewer = await this.care.getStaffByUserId(user.sub);
    await this.repo.updateRequest(id, {
      status: approve
        ? PROFILE_REQUEST_STATUS.APPROVED
        : PROFILE_REQUEST_STATUS.REJECTED,
      reviewedById: reviewer?.id ?? null,
      reviewedByName: reviewer
        ? staffDisplayName(reviewer.fullName, reviewer.title)
        : 'Quản trị viên',
      reviewedAt: this.clock.now(),
      reviewNote: note?.trim() || null,
    });
    return (await this.repo.getRequest(id))!;
  }
}
