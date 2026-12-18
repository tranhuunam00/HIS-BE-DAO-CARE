import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Brackets, DataSource, In } from 'typeorm';
import {
  nextSequenceCode,
  retryOnUniqueViolation,
} from '../../../../common/database/sequence.helpers';
import { APPOINTMENT_ACTIVE_STATUSES } from '../../../../common/constants/workflow.constants';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { SpecialtyOrmEntity } from '../../../medical/infrastructure/database/specialty.entity';
import { StaffScheduleTemplateOrmEntity } from '../../../engine/infrastructure/database/staff-schedule-template.entity';
import { AppointmentOrmEntity } from '../../../reception/infrastructure/database/appointment.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { REGISTRATION_STATUS } from '../../domain/constants/website.constants';
import type {
  BranchPublicProfile,
  DirectoryBranch,
  DirectoryStaff,
  HealthContent,
  ListFilter,
  MembershipBenefit,
  MembershipPackage,
  MembershipRegistration,
  PartnerFacility,
  ScheduleEntry,
  StaffPublicProfile,
  StaffRef,
  SupportRequest,
} from '../../domain/entities/website.models';
import type {
  BenefitInput,
  ContentInput,
  IWebsiteRepository,
  PackageInput,
  PartnerInput,
  RegistrationInput,
  SupportInput,
} from '../../domain/repositories/website.repository.interface';
import { BranchPublicProfileOrmEntity } from '../database/branch-public-profile.entity';
import { HealthContentOrmEntity } from '../database/health-content.entity';
import { MembershipBenefitOrmEntity } from '../database/membership-benefit.entity';
import { MembershipPackageOrmEntity } from '../database/membership-package.entity';
import { MembershipRegistrationOrmEntity } from '../database/membership-registration.entity';
import { PartnerFacilityOrmEntity } from '../database/partner-facility.entity';
import { SiteSettingOrmEntity } from '../database/site-setting.entity';
import { StaffPublicProfileOrmEntity } from '../database/staff-public-profile.entity';
import { SupportRequestOrmEntity } from '../database/support-request.entity';

const num = (v: string | number | null | undefined): number | null =>
  v == null || v === '' ? null : Number(v);
const str = (v: number | null | undefined): string | null =>
  v == null ? null : String(v);
const like = (q: string) => `%${q.replace(/[%_\\]/g, (c) => `\\${c}`)}%`;

const toStaffRef = (s: StaffOrmEntity | null | undefined): StaffRef | null =>
  s
    ? {
        id: s.id,
        fullName: s.fullName,
        academicTitle: s.academicTitle ?? null,
        degree: s.degree ?? null,
        avatarUrl: s.avatarUrl ?? null,
        gender: s.gender ?? null,
      }
    : null;

const toPackage = (o: MembershipPackageOrmEntity): MembershipPackage => ({
  id: o.id,
  code: o.code,
  name: o.name,
  subtitle: o.subtitle,
  tag: o.tag,
  badge: o.badge,
  priceAmount: num(o.priceAmount),
  extraMemberPrice: num(o.extraMemberPrice),
  baseMembers: o.baseMembers,
  maxMembers: o.maxMembers,
  perks: o.perks ?? [],
  isFeatured: o.isFeatured,
  sortOrder: o.sortOrder,
  isActive: o.isActive,
});

const toBenefit = (o: MembershipBenefitOrmEntity): MembershipBenefit => ({
  id: o.id,
  label: o.label,
  values: o.values ?? {},
  sortOrder: o.sortOrder,
  isActive: o.isActive,
});

const toContent = (o: HealthContentOrmEntity): HealthContent => ({
  id: o.id,
  kind: o.kind,
  slug: o.slug,
  title: o.title,
  summary: o.summary,
  topic: o.topic,
  filterTopic: o.filterTopic,
  tag: o.tag,
  months: o.months,
  monthNumbers: o.monthNumbers ?? [],
  bullets: o.bullets ?? [],
  steps: o.steps ?? [],
  body: o.body ?? [],
  meta: o.meta ?? {},
  readingMinutes: o.readingMinutes,
  reviewerStaffId: o.reviewerStaffId,
  reviewer: toStaffRef(o.reviewer),
  isFeatured: o.isFeatured,
  showOnHome: o.showOnHome,
  sortOrder: o.sortOrder,
  isPublished: o.isPublished,
  updatedAt: o.updatedAt,
});

const toPartner = (o: PartnerFacilityOrmEntity): PartnerFacility => ({
  id: o.id,
  type: o.type,
  name: o.name,
  organization: o.organization,
  specialty: o.specialty,
  province: o.province,
  district: o.district,
  address: o.address,
  phone: o.phone,
  workingHours: o.workingHours,
  latitude: num(o.latitude),
  longitude: num(o.longitude),
  acceptsReferral: o.acceptsReferral,
  acceptsInsurance: o.acceptsInsurance,
  open24h: o.open24h,
  homeDelivery: o.homeDelivery,
  isActive: o.isActive,
});

const toRegistration = (
  o: MembershipRegistrationOrmEntity,
): MembershipRegistration => ({
  id: o.id,
  code: o.code,
  packageId: o.packageId,
  packageName: o.package?.name ?? null,
  doctorId: o.doctorId,
  doctorName: o.doctor?.fullName ?? null,
  branchId: o.branchId,
  branchName: o.branch?.name ?? null,
  memberCount: o.memberCount,
  fullName: o.fullName,
  phone: o.phone,
  note: o.note,
  userId: o.userId,
  householdId: o.householdId ?? null,
  paymentMethod: o.paymentMethod ?? null,
  quotedAmount: num(o.quotedAmount),
  status: o.status,
  handledBy: o.handledBy,
  staffNote: o.staffNote,
  activatedAt: o.activatedAt,
  createdAt: o.createdAt,
});

const toSupport = (o: SupportRequestOrmEntity): SupportRequest => ({
  id: o.id,
  code: o.code,
  fullName: o.fullName,
  phone: o.phone,
  topic: o.topic,
  content: o.content,
  userId: o.userId,
  status: o.status,
  handledBy: o.handledBy,
  staffNote: o.staffNote,
  resolvedAt: o.resolvedAt,
  createdAt: o.createdAt,
});

const toStaffProfile = (
  o: StaffPublicProfileOrmEntity,
): StaffPublicProfile => ({
  staffId: o.staffId,
  bio: o.bio,
  languages: o.languages ?? [],
  expertise: o.expertise ?? [],
  practiceSinceYear: o.practiceSinceYear,
  familyCapacity: o.familyCapacity,
  isAcceptingFamilies: o.isAcceptingFamilies,
  isListed: o.isListed,
  fiveStarRate: num(o.fiveStarRate),
  specialtyLevel: o.specialtyLevel,
  specialtyGroup: o.specialtyGroup,
  focusAreas: o.focusAreas ?? [],
});

const toBranchProfile = (
  o: BranchPublicProfileOrmEntity,
): BranchPublicProfile => ({
  branchId: o.branchId,
  region: o.region,
  serviceArea: o.serviceArea,
  latitude: num(o.latitude),
  longitude: num(o.longitude),
});

const toDirectoryBranch = (b: BranchOrmEntity): DirectoryBranch => ({
  id: b.id,
  code: b.code,
  name: b.name,
  hotline: b.hotline,
  email: b.email,
  province: b.province,
  district: b.district,
  addressDetail: b.addressDetail,
  googleMapUrl: b.googleMapUrl,
  workingDays: b.workingDays,
  openTime: b.openTime,
  closeTime: b.closeTime,
});

@Injectable()
export class WebsiteRepository implements IWebsiteRepository {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private get packages() {
    return this.ds.getRepository(MembershipPackageOrmEntity);
  }
  private get benefits() {
    return this.ds.getRepository(MembershipBenefitOrmEntity);
  }
  private get contents() {
    return this.ds.getRepository(HealthContentOrmEntity);
  }
  private get partners() {
    return this.ds.getRepository(PartnerFacilityOrmEntity);
  }
  private get settings() {
    return this.ds.getRepository(SiteSettingOrmEntity);
  }
  private get registrations() {
    return this.ds.getRepository(MembershipRegistrationOrmEntity);
  }
  private get supports() {
    return this.ds.getRepository(SupportRequestOrmEntity);
  }
  private get staffProfiles() {
    return this.ds.getRepository(StaffPublicProfileOrmEntity);
  }
  private get branchProfiles() {
    return this.ds.getRepository(BranchPublicProfileOrmEntity);
  }

  // ── Gói & quyền lợi
  async listPackages(filter: ListFilter): Promise<MembershipPackage[]> {
    const rows = await this.packages.find({
      where: filter.onlyActive ? { isActive: true } : {},
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    return rows.map(toPackage);
  }

  async findPackage(id: string) {
    const o = await this.packages.findOne({ where: { id } });
    return o ? toPackage(o) : null;
  }

  async findPackageByCode(code: string) {
    const o = await this.packages.findOne({ where: { code } });
    return o ? toPackage(o) : null;
  }

  async savePackage(id: string | null, input: PackageInput) {
    const entity = this.packages.create({
      ...(id ? { id } : {}),
      ...input,
      priceAmount: str(input.priceAmount),
      extraMemberPrice: str(input.extraMemberPrice),
    });
    return toPackage(await this.packages.save(entity));
  }

  async listBenefits(filter: ListFilter) {
    const rows = await this.benefits.find({
      where: filter.onlyActive ? { isActive: true } : {},
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    return rows.map(toBenefit);
  }

  async findBenefit(id: string) {
    const o = await this.benefits.findOne({ where: { id } });
    return o ? toBenefit(o) : null;
  }

  async saveBenefit(id: string | null, input: BenefitInput) {
    return toBenefit(
      await this.benefits.save(
        this.benefits.create({ ...(id ? { id } : {}), ...input }),
      ),
    );
  }

  async deleteBenefit(id: string) {
    await this.benefits.delete({ id });
  }

  // ── Nội dung
  async listContents(filter: ListFilter) {
    const qb = this.contents
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.reviewer', 'reviewer')
      .orderBy('c.sort_order', 'ASC')
      .addOrderBy('c.created_at', 'ASC');
    if (filter.kind) qb.andWhere('c.kind = :kind', { kind: filter.kind });
    if (filter.onlyPublished) qb.andWhere('c.is_published = true');
    if (filter.showOnHome) qb.andWhere('c.show_on_home = true');
    if (filter.topic)
      qb.andWhere('(c.topic = :topic OR c.filter_topic = :topic)', {
        topic: filter.topic,
      });
    if (filter.search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('c.title ILIKE :q', { q: like(filter.search!) })
            .orWhere('c.summary ILIKE :q'),
        ),
      );
    }
    return (await qb.getMany()).map(toContent);
  }

  async findContent(id: string) {
    const o = await this.contents.findOne({
      where: { id },
      relations: { reviewer: true },
    });
    return o ? toContent(o) : null;
  }

  async findContentBySlug(slug: string) {
    const o = await this.contents.findOne({
      where: { slug },
      relations: { reviewer: true },
    });
    return o ? toContent(o) : null;
  }

  async saveContent(id: string | null, input: ContentInput) {
    const saved = await this.contents.save(
      this.contents.create({ ...(id ? { id } : {}), ...input }),
    );
    return (await this.findContent(saved.id))!;
  }

  async deleteContent(id: string) {
    await this.contents.delete({ id });
  }

  // ── Cơ sở liên kết
  async listPartners(filter: ListFilter) {
    const qb = this.partners
      .createQueryBuilder('p')
      .orderBy('p.type', 'ASC')
      .addOrderBy('p.name', 'ASC');
    if (filter.onlyActive) qb.andWhere('p.is_active = true');
    if (filter.type) qb.andWhere('p.type = :type', { type: filter.type });
    if (filter.province)
      qb.andWhere('p.province ILIKE :province', {
        province: like(filter.province),
      });
    if (filter.search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('p.name ILIKE :q', { q: like(filter.search!) })
            .orWhere('p.specialty ILIKE :q')
            .orWhere('p.organization ILIKE :q')
            .orWhere('p.district ILIKE :q'),
        ),
      );
    }
    return (await qb.getMany()).map(toPartner);
  }

  async findPartner(id: string) {
    const o = await this.partners.findOne({ where: { id } });
    return o ? toPartner(o) : null;
  }

  async savePartner(id: string | null, input: PartnerInput) {
    const entity = this.partners.create({
      ...(id ? { id } : {}),
      ...input,
      latitude: str(input.latitude),
      longitude: str(input.longitude),
    });
    return toPartner(await this.partners.save(entity));
  }

  async deletePartner(id: string) {
    await this.partners.delete({ id });
  }

  async countPartners() {
    return this.partners.count({ where: { isActive: true } });
  }

  // ── Cấu hình
  async getSettings() {
    const rows = await this.settings.find();
    return Object.fromEntries(rows.map((r) => [r.key, r.value]));
  }

  async saveSetting(key: string, value: unknown, userId: string | null) {
    await this.settings.save(
      this.settings.create({ key, value, updatedBy: userId }),
    );
  }

  // ── Đăng ký gói
  private async findRegistrationOrm(id: string) {
    return this.registrations.findOne({
      where: { id },
      relations: { package: true, doctor: true, branch: true },
    });
  }

  async createRegistration(input: RegistrationInput, codePrefix: string) {
    const id = await retryOnUniqueViolation(() =>
      this.ds.transaction(async (manager) => {
        const code = await nextSequenceCode(
          manager,
          MembershipRegistrationOrmEntity,
          'code',
          codePrefix,
        );
        const repo = manager.getRepository(MembershipRegistrationOrmEntity);
        const saved = await repo.save(
          repo.create({
            ...input,
            code,
            quotedAmount: str(input.quotedAmount),
            handledBy: null,
            staffNote: null,
            activatedAt: null,
          }),
        );
        return saved.id;
      }),
    );
    return toRegistration((await this.findRegistrationOrm(id))!);
  }

  async listRegistrations(filter: ListFilter) {
    const qb = this.registrations
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.package', 'package')
      .leftJoinAndSelect('r.doctor', 'doctor')
      .leftJoinAndSelect('r.branch', 'branch')
      .orderBy('r.created_at', 'DESC');
    if (filter.status)
      qb.andWhere('r.status = :status', { status: filter.status });
    if (filter.search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('r.code ILIKE :q', { q: like(filter.search!) })
            .orWhere('r.full_name ILIKE :q')
            .orWhere('r.phone ILIKE :q'),
        ),
      );
    }
    return (await qb.getMany()).map(toRegistration);
  }

  async findRegistration(id: string) {
    const o = await this.findRegistrationOrm(id);
    return o ? toRegistration(o) : null;
  }

  async updateRegistration(id: string, patch: Partial<MembershipRegistration>) {
    await this.registrations.update(
      { id },
      {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.doctorId !== undefined ? { doctorId: patch.doctorId } : {}),
        ...(patch.branchId !== undefined ? { branchId: patch.branchId } : {}),
        ...(patch.staffNote !== undefined
          ? { staffNote: patch.staffNote }
          : {}),
        ...(patch.handledBy !== undefined
          ? { handledBy: patch.handledBy }
          : {}),
        ...(patch.activatedAt !== undefined
          ? { activatedAt: patch.activatedAt }
          : {}),
      },
    );
    return (await this.findRegistration(id))!;
  }

  async countActiveHouseholds() {
    const rows: Array<{ doctorId: string; count: string }> =
      await this.registrations
        .createQueryBuilder('r')
        .select('r.doctor_id', 'doctorId')
        .addSelect('COUNT(*)', 'count')
        .where('r.status = :status', { status: REGISTRATION_STATUS.ACTIVE })
        .andWhere('r.doctor_id IS NOT NULL')
        .groupBy('r.doctor_id')
        .getRawMany();
    return Object.fromEntries(rows.map((r) => [r.doctorId, Number(r.count)]));
  }

  async countAllActiveHouseholds() {
    return this.registrations.count({
      where: { status: REGISTRATION_STATUS.ACTIVE },
    });
  }

  // ── Yêu cầu hỗ trợ
  async createSupportRequest(input: SupportInput, codePrefix: string) {
    const saved = await retryOnUniqueViolation(() =>
      this.ds.transaction(async (manager) => {
        const code = await nextSequenceCode(
          manager,
          SupportRequestOrmEntity,
          'code',
          codePrefix,
        );
        const repo = manager.getRepository(SupportRequestOrmEntity);
        return repo.save(
          repo.create({
            ...input,
            code,
            handledBy: null,
            staffNote: null,
            resolvedAt: null,
          }),
        );
      }),
    );
    return toSupport(saved);
  }

  async listSupportRequests(filter: ListFilter) {
    const qb = this.supports
      .createQueryBuilder('s')
      .orderBy('s.created_at', 'DESC');
    if (filter.status)
      qb.andWhere('s.status = :status', { status: filter.status });
    if (filter.type) qb.andWhere('s.topic = :topic', { topic: filter.type });
    if (filter.search) {
      qb.andWhere(
        new Brackets((w) =>
          w
            .where('s.code ILIKE :q', { q: like(filter.search!) })
            .orWhere('s.full_name ILIKE :q')
            .orWhere('s.phone ILIKE :q'),
        ),
      );
    }
    return (await qb.getMany()).map(toSupport);
  }

  async findSupportRequest(id: string) {
    const o = await this.supports.findOne({ where: { id } });
    return o ? toSupport(o) : null;
  }

  async updateSupportRequest(id: string, patch: Partial<SupportRequest>) {
    await this.supports.update(
      { id },
      {
        ...(patch.status !== undefined ? { status: patch.status } : {}),
        ...(patch.staffNote !== undefined
          ? { staffNote: patch.staffNote }
          : {}),
        ...(patch.handledBy !== undefined
          ? { handledBy: patch.handledBy }
          : {}),
        ...(patch.resolvedAt !== undefined
          ? { resolvedAt: patch.resolvedAt }
          : {}),
      },
    );
    return (await this.findSupportRequest(id))!;
  }

  // ── Hồ sơ công khai
  async listStaffProfiles() {
    return (await this.staffProfiles.find()).map(toStaffProfile);
  }

  async saveStaffProfile(profile: StaffPublicProfile) {
    return toStaffProfile(
      await this.staffProfiles.save(
        this.staffProfiles.create({
          ...profile,
          fiveStarRate: str(profile.fiveStarRate),
        }),
      ),
    );
  }

  async listBranchProfiles() {
    return (await this.branchProfiles.find()).map(toBranchProfile);
  }

  async saveBranchProfile(profile: BranchPublicProfile) {
    const entity = this.branchProfiles.create({
      ...profile,
      latitude: str(profile.latitude),
      longitude: str(profile.longitude),
    });
    return toBranchProfile(await this.branchProfiles.save(entity));
  }

  // ── Đọc dữ liệu org / engine / reception
  private async directoryStaff(where: {
    title?: string;
    id?: string;
  }): Promise<DirectoryStaff[]> {
    const qb = this.ds
      .getRepository(StaffOrmEntity)
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.assignments', 'a')
      .leftJoinAndSelect('a.branch', 'b')
      .where('s.is_active = true')
      .orderBy('s.full_name', 'ASC');
    if (where.title) qb.andWhere('s.title = :title', { title: where.title });
    if (where.id) qb.andWhere('s.id = :id', { id: where.id });
    const staff = await qb.getMany();
    const specialtyIds = [
      ...new Set(
        staff.flatMap((s) =>
          (s.assignments ?? [])
            .map((a) => a.specialtyId)
            .filter((x): x is string => !!x),
        ),
      ),
    ];
    const specialties = specialtyIds.length
      ? await this.ds
          .getRepository(SpecialtyOrmEntity)
          .find({ where: { id: In(specialtyIds) } })
      : [];
    const specName = new Map(specialties.map((s) => [s.id, s.name]));
    return staff.map((s) => ({
      ...toStaffRef(s)!,
      title: s.title,
      assignments: (s.assignments ?? [])
        .filter((a) => a.branch?.isActive !== false)
        .map((a) => ({
          branchId: a.branchId,
          branchName: a.branch?.name ?? null,
          specialtyId: a.specialtyId,
          specialtyName: a.specialtyId
            ? (specName.get(a.specialtyId) ?? null)
            : null,
          isPrimary: a.isPrimary,
        })),
    }));
  }

  listDirectoryStaff(title: string) {
    return this.directoryStaff({ title });
  }

  async findDirectoryStaff(id: string) {
    return (await this.directoryStaff({ id }))[0] ?? null;
  }

  async listDirectoryBranches() {
    const rows = await this.ds
      .getRepository(BranchOrmEntity)
      .find({ where: { isActive: true }, order: { name: 'ASC' } });
    return rows.map(toDirectoryBranch);
  }

  async listSchedules(staffIds: string[]): Promise<ScheduleEntry[]> {
    if (staffIds.length === 0) return [];
    const rows = await this.ds
      .getRepository(StaffScheduleTemplateOrmEntity)
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.shift', 'shift')
      .leftJoinAndSelect('t.branch', 'branch')
      .where('t.staff_id IN (:...ids)', { ids: staffIds })
      .andWhere('t.effective_date <= CURRENT_DATE')
      .getMany();
    return rows
      .filter((t) => t.shift && t.shift.isActive !== false)
      .map((t) => ({
        staffId: t.staffId,
        branchId: t.branchId,
        branchName: t.branch?.name ?? null,
        dayOfWeek: t.dayOfWeek,
        shiftName: t.shift.name,
        startTime: t.shift.startTime,
        endTime: t.shift.endTime,
      }));
  }

  async countAppointmentsByBranchAndStart(date: string) {
    const rows: Array<{ branchId: string; start: string; count: string }> =
      await this.ds
        .getRepository(AppointmentOrmEntity)
        .createQueryBuilder('a')
        .select('a.branch_id', 'branchId')
        .addSelect('a.start_time', 'start')
        .addSelect('COUNT(*)', 'count')
        .where('a.appointment_date = :date', { date })
        .andWhere('a.status IN (:...statuses)', {
          statuses: APPOINTMENT_ACTIVE_STATUSES,
        })
        .groupBy('a.branch_id')
        .addGroupBy('a.start_time')
        .getRawMany();
    const out: Record<string, Record<string, number>> = {};
    for (const r of rows) {
      const start = String(r.start).slice(0, 5);
      (out[r.branchId] ??= {})[start] = Number(r.count);
    }
    return out;
  }

  async countWaitingByBranch(date: string, waitingStatuses: readonly string[]) {
    const rows: Array<{ branchId: string; count: string }> = await this.ds
      .getRepository(PatientVisitOrmEntity)
      .createQueryBuilder('v')
      .select('v.branch_id', 'branchId')
      .addSelect('COUNT(*)', 'count')
      .where('CAST(v.created_at AS date) = :day', { day: date })
      .andWhere('v.status IN (:...statuses)', {
        statuses: [...waitingStatuses],
      })
      .groupBy('v.branch_id')
      .getRawMany();
    return Object.fromEntries(rows.map((r) => [r.branchId, Number(r.count)]));
  }

  async completedVisitsByDoctor(doctorIds: string[], completedStatus: string) {
    if (doctorIds.length === 0) return {};
    const rows: Array<{ doctorId: string; count: string }> = await this.ds
      .getRepository(PatientVisitOrmEntity)
      .createQueryBuilder('v')
      .select('v.current_doctor_id', 'doctorId')
      .addSelect('COUNT(*)', 'count')
      .where('v.current_doctor_id IN (:...ids)', { ids: doctorIds })
      .andWhere('v.status = :status', { status: completedStatus })
      .groupBy('v.current_doctor_id')
      .addGroupBy('v.patient_id')
      .getRawMany();
    const out: Record<string, number[]> = {};
    for (const r of rows) (out[r.doctorId] ??= []).push(Number(r.count));
    return out;
  }
}
