import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Not, Repository } from 'typeorm';
import type {
  ProfileRequestStatus,
  ProfileSection,
} from '../../domain/constants/staff-profile.constants';
import type {
  AcademicPayload,
  LicensePayload,
  ProfileChangeRequest,
  SelfProfilePatch,
  SpecialtyPayload,
  StaffSelfProfile,
} from '../../domain/entities/staff-profile.models';
import type {
  IStaffProfileRepository,
  NewProfileRequest,
  ProfileRequestReview,
} from '../../domain/repositories/staff-profile.repository.interface';
import { StaffProfileChangeOrmEntity } from '../database/staff-profile-change.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { PracticingCertificateOrmEntity } from '../../../org/infrastructure/database/practicing-certificate.entity';
import { StaffPublicProfileOrmEntity } from '../../../website/infrastructure/database/staff-public-profile.entity';

/** Trường thuộc bảng staff mà nhân viên được tự cập nhật. */
const STAFF_SELF_FIELDS = [
  'phone',
  'email',
  'address',
  'nickname',
  'avatarUrl',
] as const;
/** Trường thuộc staff_public_profiles mà nhân viên được tự cập nhật. */
const PUBLIC_SELF_FIELDS = [
  'bio',
  'languages',
  'expertise',
  'practiceSinceYear',
  'isAcceptingFamilies',
  'otherWorkplaces',
] as const;

const isoDate = (d: Date | string | null | undefined): string | null =>
  d ? new Date(d).toISOString().slice(0, 10) : null;

const pick = <T extends object>(src: T, keys: readonly string[]) =>
  Object.fromEntries(
    Object.entries(src).filter(([k, v]) => keys.includes(k) && v !== undefined),
  );

const toRequest = (r: StaffProfileChangeOrmEntity): ProfileChangeRequest => ({
  id: r.id,
  staffId: r.staffId,
  staffName: r.staff?.fullName ?? null,
  staffCode: r.staff?.staffCode ?? null,
  section: r.section as ProfileSection,
  payload: r.payload,
  previous: r.previous ?? null,
  status: r.status as ProfileRequestStatus,
  requestedAt: r.requestedAt,
  reviewedById: r.reviewedById,
  reviewedByName: r.reviewedByName,
  reviewedAt: r.reviewedAt,
  reviewNote: r.reviewNote,
});

@Injectable()
export class StaffProfileRepository implements IStaffProfileRepository {
  constructor(
    @InjectRepository(StaffProfileChangeOrmEntity)
    private readonly changes: Repository<StaffProfileChangeOrmEntity>,
    private readonly dataSource: DataSource,
  ) {}

  private get staff() {
    return this.dataSource.getRepository(StaffOrmEntity);
  }
  private get publicProfiles() {
    return this.dataSource.getRepository(StaffPublicProfileOrmEntity);
  }
  private get certificates() {
    return this.dataSource.getRepository(PracticingCertificateOrmEntity);
  }

  /** Bảo đảm có dòng hồ sơ công khai trước khi cập nhật. */
  private async ensurePublic(staffId: string) {
    const existing = await this.publicProfiles.findOneBy({ staffId });
    if (existing) return;
    await this.publicProfiles.insert({ staffId });
  }

  async findStaffIdByUserId(userId: string): Promise<string | null> {
    const s = await this.staff.findOne({
      where: { userId },
      select: { id: true },
    });
    return s?.id ?? null;
  }

  async getProfile(staffId: string): Promise<StaffSelfProfile | null> {
    const s = await this.staff.findOne({
      where: { id: staffId },
      relations: { certificate: true, assignments: { branch: true } },
    });
    if (!s) return null;
    const p = await this.publicProfiles.findOneBy({ staffId });
    const c = s.certificate;
    return {
      id: s.id,
      userId: s.userId,
      staffCode: s.staffCode,
      fullName: s.fullName,
      dateOfBirth: isoDate(s.dateOfBirth),
      gender: s.gender,
      title: s.title,
      phone: s.phone,
      email: s.email,
      address: s.address,
      nickname: s.nickname,
      avatarUrl: s.avatarUrl,
      academicTitle: s.academicTitle,
      degree: s.degree,
      updatedAt: s.updatedAt,
      certificate: c
        ? {
            certificateNumber: c.certificateNumber,
            issuedDate: isoDate(c.issuedDate)!,
            expiryDate: isoDate(c.expiryDate),
            issuedBy: c.issuedBy,
            scopeOfPractice: c.scopeOfPractice,
            signatureScanUrl: c.signatureScanUrl,
          }
        : null,
      assignments: (s.assignments ?? []).map((a) => ({
        id: a.id,
        branchId: a.branchId,
        branchName: a.branch?.name ?? null,
        specialtyId: a.specialtyId,
        isPrimary: a.isPrimary,
      })),
      public: {
        bio: p?.bio ?? null,
        languages: p?.languages ?? [],
        expertise: p?.expertise ?? [],
        practiceSinceYear: p?.practiceSinceYear ?? null,
        isAcceptingFamilies: p?.isAcceptingFamilies ?? true,
        familyCapacity: p?.familyCapacity ?? null,
        specialtyLevel: p?.specialtyLevel ?? null,
        trainingInstitution: p?.trainingInstitution ?? null,
        graduationYear: p?.graduationYear ?? null,
        specialtyGroup: p?.specialtyGroup ?? null,
        focusAreas: p?.focusAreas ?? [],
        otherWorkplaces: p?.otherWorkplaces ?? [],
      },
    };
  }

  async updateSelf(staffId: string, patch: SelfProfilePatch): Promise<void> {
    const staffPart = pick(patch, STAFF_SELF_FIELDS);
    const publicPart = pick(patch, PUBLIC_SELF_FIELDS);
    if (Object.keys(staffPart).length)
      await this.staff.update({ id: staffId }, staffPart);
    if (Object.keys(publicPart).length) {
      await this.ensurePublic(staffId);
      await this.publicProfiles.update({ staffId }, publicPart);
    }
  }

  async listRequests(filter: {
    staffId?: string;
    status?: ProfileRequestStatus;
  }): Promise<ProfileChangeRequest[]> {
    const rows = await this.changes.find({
      where: {
        ...(filter.staffId ? { staffId: filter.staffId } : {}),
        ...(filter.status ? { status: filter.status } : {}),
      },
      relations: { staff: true },
      order: { requestedAt: 'DESC' },
    });
    return rows.map(toRequest);
  }

  async getRequest(id: string): Promise<ProfileChangeRequest | null> {
    const r = await this.changes.findOne({
      where: { id },
      relations: { staff: true },
    });
    return r ? toRequest(r) : null;
  }

  async createRequest(input: NewProfileRequest): Promise<ProfileChangeRequest> {
    const saved = await this.changes.save(
      this.changes.create({
        staffId: input.staffId,
        section: input.section,
        payload: input.payload as unknown as Record<string, unknown>,
        previous: input.previous as unknown as Record<string, unknown> | null,
        requestedAt: input.requestedAt,
      }),
    );
    return (await this.getRequest(saved.id))!;
  }

  async updateRequest(id: string, review: ProfileRequestReview): Promise<void> {
    await this.changes.update({ id }, review);
  }

  async applyAcademic(staffId: string, p: AcademicPayload): Promise<void> {
    await this.staff.update(
      { id: staffId },
      { academicTitle: p.academicTitle || null, degree: p.degree || null },
    );
    await this.ensurePublic(staffId);
    await this.publicProfiles.update(
      { staffId },
      {
        specialtyLevel: p.specialtyLevel || null,
        trainingInstitution: p.trainingInstitution || null,
        graduationYear: p.graduationYear ?? null,
      },
    );
  }

  async applySpecialty(staffId: string, p: SpecialtyPayload): Promise<void> {
    await this.ensurePublic(staffId);
    await this.publicProfiles.update(
      { staffId },
      { specialtyGroup: p.specialtyGroup, focusAreas: p.focusAreas },
    );
  }

  async applyLicense(
    staffId: string,
    p: LicensePayload & { expiryDate: string | null },
  ): Promise<void> {
    const values = {
      certificateNumber: p.certificateNumber.trim(),
      issuedDate: new Date(p.issuedDate),
      expiryDate: p.expiryDate ? new Date(p.expiryDate) : null,
      issuedBy: p.issuedBy.trim(),
      scopeOfPractice: p.scopeOfPractice.trim(),
    };
    const existing = await this.certificates.findOneBy({ staffId });
    if (existing) await this.certificates.update({ id: existing.id }, values);
    else await this.certificates.insert({ staffId, ...values });
  }

  async isLicenseNumberTaken(
    number: string,
    exceptStaffId: string,
  ): Promise<boolean> {
    return this.certificates.exists({
      where: { certificateNumber: number.trim(), staffId: Not(exceptStaffId) },
    });
  }
}
