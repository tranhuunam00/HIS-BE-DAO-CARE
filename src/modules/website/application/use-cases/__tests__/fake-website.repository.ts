/* eslint-disable @typescript-eslint/require-await -- repository giả trong bộ nhớ, giữ chữ ký async của interface */
import type {
  BranchPublicProfile,
  DirectoryBranch,
  DirectoryStaff,
  HealthContent,
  MembershipBenefit,
  MembershipPackage,
  MembershipRegistration,
  PartnerFacility,
  ScheduleEntry,
  StaffPublicProfile,
  SupportRequest,
} from '../../../domain/entities/website.models';
import type { IWebsiteRepository } from '../../../domain/repositories/website.repository.interface';

let seq = 0;
const nextId = () => `id-${++seq}`;

/** Repository giả lưu trong bộ nhớ cho test use case. */
export class FakeWebsiteRepository implements IWebsiteRepository {
  packages: MembershipPackage[] = [];
  benefits: MembershipBenefit[] = [];
  contents: HealthContent[] = [];
  partners: PartnerFacility[] = [];
  settings: Record<string, unknown> = {};
  registrations: MembershipRegistration[] = [];
  supports: SupportRequest[] = [];
  staffProfiles: StaffPublicProfile[] = [];
  branchProfiles: BranchPublicProfile[] = [];
  staff: DirectoryStaff[] = [];
  branches: DirectoryBranch[] = [];
  schedules: ScheduleEntry[] = [];
  booked: Record<string, Record<string, number>> = {};
  waiting: Record<string, number> = {};
  visits: Record<string, number[]> = {};

  async listPackages(f: { onlyActive?: boolean }) {
    return this.packages.filter((p) => !f.onlyActive || p.isActive);
  }
  async findPackage(id: string) {
    return this.packages.find((p) => p.id === id) ?? null;
  }
  async findPackageByCode(code: string) {
    return this.packages.find((p) => p.code === code) ?? null;
  }
  async savePackage(id: string | null, input: Omit<MembershipPackage, 'id'>) {
    const item = { id: id ?? nextId(), ...input };
    this.packages = [...this.packages.filter((p) => p.id !== item.id), item];
    return item;
  }
  async listBenefits(f: { onlyActive?: boolean }) {
    return this.benefits.filter((b) => !f.onlyActive || b.isActive);
  }
  async findBenefit(id: string) {
    return this.benefits.find((b) => b.id === id) ?? null;
  }
  async saveBenefit(id: string | null, input: Omit<MembershipBenefit, 'id'>) {
    const item = { id: id ?? nextId(), ...input };
    this.benefits = [...this.benefits.filter((b) => b.id !== item.id), item];
    return item;
  }
  async deleteBenefit(id: string) {
    this.benefits = this.benefits.filter((b) => b.id !== id);
  }

  async listContents(f: {
    kind?: string;
    onlyPublished?: boolean;
    showOnHome?: boolean;
    topic?: string;
  }) {
    return this.contents.filter(
      (c) =>
        (!f.kind || c.kind === f.kind) &&
        (!f.onlyPublished || c.isPublished) &&
        (!f.showOnHome || c.showOnHome) &&
        (!f.topic || c.topic === f.topic || c.filterTopic === f.topic),
    );
  }
  async findContent(id: string) {
    return this.contents.find((c) => c.id === id) ?? null;
  }
  async findContentBySlug(slug: string) {
    return this.contents.find((c) => c.slug === slug) ?? null;
  }
  async saveContent(
    id: string | null,
    input: Omit<HealthContent, 'id' | 'reviewer' | 'updatedAt'>,
  ) {
    const item: HealthContent = {
      id: id ?? nextId(),
      ...input,
      reviewer: null,
      updatedAt: new Date(0),
    };
    this.contents = [...this.contents.filter((c) => c.id !== item.id), item];
    return item;
  }
  async deleteContent(id: string) {
    this.contents = this.contents.filter((c) => c.id !== id);
  }

  async listPartners(f: { onlyActive?: boolean; type?: string }) {
    return this.partners.filter(
      (p) => (!f.onlyActive || p.isActive) && (!f.type || p.type === f.type),
    );
  }
  async findPartner(id: string) {
    return this.partners.find((p) => p.id === id) ?? null;
  }
  async savePartner(id: string | null, input: Omit<PartnerFacility, 'id'>) {
    const item = { id: id ?? nextId(), ...input };
    this.partners = [...this.partners.filter((p) => p.id !== item.id), item];
    return item;
  }
  async deletePartner(id: string) {
    this.partners = this.partners.filter((p) => p.id !== id);
  }
  async countPartners() {
    return this.partners.filter((p) => p.isActive).length;
  }

  async getSettings() {
    return { ...this.settings };
  }
  async saveSetting(key: string, value: unknown) {
    this.settings[key] = value;
  }

  async createRegistration(
    input: Omit<
      MembershipRegistration,
      | 'id'
      | 'code'
      | 'packageName'
      | 'doctorName'
      | 'branchName'
      | 'handledBy'
      | 'staffNote'
      | 'activatedAt'
      | 'createdAt'
    >,
    prefix: string,
  ) {
    const item: MembershipRegistration = {
      ...input,
      id: nextId(),
      code: `${prefix}${String(this.registrations.length + 1).padStart(4, '0')}`,
      packageName:
        this.packages.find((p) => p.id === input.packageId)?.name ?? null,
      doctorName: null,
      branchName: null,
      handledBy: null,
      staffNote: null,
      activatedAt: null,
      createdAt: new Date(0),
    };
    this.registrations.push(item);
    return item;
  }
  async listRegistrations(f: { status?: string }) {
    return this.registrations.filter((r) => !f.status || r.status === f.status);
  }
  async findRegistration(id: string) {
    return this.registrations.find((r) => r.id === id) ?? null;
  }
  async updateRegistration(id: string, patch: Partial<MembershipRegistration>) {
    const r = this.registrations.find((x) => x.id === id)!;
    Object.assign(r, patch);
    return r;
  }
  async countActiveHouseholds() {
    const out: Record<string, number> = {};
    for (const r of this.registrations)
      if (r.status === 'ACTIVE' && r.doctorId)
        out[r.doctorId] = (out[r.doctorId] ?? 0) + 1;
    return out;
  }
  async countAllActiveHouseholds() {
    return this.registrations.filter((r) => r.status === 'ACTIVE').length;
  }

  async createSupportRequest(
    input: Omit<
      SupportRequest,
      'id' | 'code' | 'handledBy' | 'staffNote' | 'resolvedAt' | 'createdAt'
    >,
    prefix: string,
  ) {
    const item: SupportRequest = {
      ...input,
      id: nextId(),
      code: `${prefix}0001`,
      handledBy: null,
      staffNote: null,
      resolvedAt: null,
      createdAt: new Date(0),
    };
    this.supports.push(item);
    return item;
  }
  async listSupportRequests(f: { status?: string; type?: string }) {
    return this.supports.filter(
      (s) =>
        (!f.status || s.status === f.status) && (!f.type || s.topic === f.type),
    );
  }
  async findSupportRequest(id: string) {
    return this.supports.find((s) => s.id === id) ?? null;
  }
  async updateSupportRequest(id: string, patch: Partial<SupportRequest>) {
    const s = this.supports.find((x) => x.id === id)!;
    Object.assign(s, patch);
    return s;
  }

  async listStaffProfiles() {
    return [...this.staffProfiles];
  }
  async saveStaffProfile(p: StaffPublicProfile) {
    this.staffProfiles = [
      ...this.staffProfiles.filter((x) => x.staffId !== p.staffId),
      p,
    ];
    return p;
  }
  async listBranchProfiles() {
    return [...this.branchProfiles];
  }
  async saveBranchProfile(p: BranchPublicProfile) {
    this.branchProfiles = [
      ...this.branchProfiles.filter((x) => x.branchId !== p.branchId),
      p,
    ];
    return p;
  }

  async listDirectoryStaff(title: string) {
    return this.staff.filter((s) => s.title === title);
  }
  async findDirectoryStaff(id: string) {
    return this.staff.find((s) => s.id === id) ?? null;
  }
  async listDirectoryBranches() {
    return [...this.branches];
  }
  async listSchedules(ids: string[]) {
    return this.schedules.filter((s) => ids.includes(s.staffId));
  }
  async countAppointmentsByBranchAndStart() {
    return this.booked;
  }
  async countWaitingByBranch() {
    return this.waiting;
  }
  async completedVisitsByDoctor() {
    return this.visits;
  }
}

export const makePackage = (
  over: Partial<MembershipPackage> = {},
): MembershipPackage => ({
  id: nextId(),
  code: `pkg-${seq}`,
  name: 'Gia đình',
  subtitle: null,
  tag: null,
  badge: null,
  priceAmount: null,
  extraMemberPrice: null,
  baseMembers: 1,
  maxMembers: 4,
  perks: [],
  isFeatured: false,
  sortOrder: 0,
  isActive: true,
  ...over,
});

export const makeDoctor = (
  over: Partial<DirectoryStaff> = {},
): DirectoryStaff => ({
  id: nextId(),
  fullName: 'BS. Test',
  academicTitle: null,
  degree: null,
  avatarUrl: null,
  gender: 'MALE',
  title: 'DOCTOR',
  assignments: [],
  ...over,
});

export const makeBranch = (
  over: Partial<DirectoryBranch> = {},
): DirectoryBranch => ({
  id: nextId(),
  code: `CN${seq}`,
  name: 'Chi nhánh',
  hotline: null,
  email: null,
  province: 'Hà Nội',
  district: null,
  addressDetail: null,
  googleMapUrl: null,
  workingDays: null,
  openTime: '08:00',
  closeTime: '20:00',
  ...over,
});
