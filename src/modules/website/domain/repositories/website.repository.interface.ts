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
  SupportRequest,
} from '../entities/website.models';

export const IWebsiteRepositoryToken = 'IWebsiteRepository';

export type PackageInput = Omit<MembershipPackage, 'id'>;
export type BenefitInput = Omit<MembershipBenefit, 'id'>;
export type ContentInput = Omit<HealthContent, 'id' | 'reviewer' | 'updatedAt'>;
export type PartnerInput = Omit<PartnerFacility, 'id'>;
export type RegistrationInput = Omit<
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
>;
export type SupportInput = Omit<
  SupportRequest,
  'id' | 'code' | 'handledBy' | 'staffNote' | 'resolvedAt' | 'createdAt'
>;

export interface IWebsiteRepository {
  // Gói thành viên & quyền lợi
  listPackages(filter: ListFilter): Promise<MembershipPackage[]>;
  findPackage(id: string): Promise<MembershipPackage | null>;
  findPackageByCode(code: string): Promise<MembershipPackage | null>;
  savePackage(
    id: string | null,
    input: PackageInput,
  ): Promise<MembershipPackage>;
  listBenefits(filter: ListFilter): Promise<MembershipBenefit[]>;
  findBenefit(id: string): Promise<MembershipBenefit | null>;
  saveBenefit(
    id: string | null,
    input: BenefitInput,
  ): Promise<MembershipBenefit>;
  deleteBenefit(id: string): Promise<void>;

  // Nội dung
  listContents(filter: ListFilter): Promise<HealthContent[]>;
  findContent(id: string): Promise<HealthContent | null>;
  findContentBySlug(slug: string): Promise<HealthContent | null>;
  saveContent(id: string | null, input: ContentInput): Promise<HealthContent>;
  deleteContent(id: string): Promise<void>;

  // Cơ sở liên kết
  listPartners(filter: ListFilter): Promise<PartnerFacility[]>;
  findPartner(id: string): Promise<PartnerFacility | null>;
  savePartner(id: string | null, input: PartnerInput): Promise<PartnerFacility>;
  deletePartner(id: string): Promise<void>;

  // Cấu hình
  getSettings(): Promise<Record<string, unknown>>;
  saveSetting(
    key: string,
    value: unknown,
    userId: string | null,
  ): Promise<void>;

  // Đăng ký gói & yêu cầu hỗ trợ (mã sinh trong transaction)
  createRegistration(
    input: RegistrationInput,
    codePrefix: string,
  ): Promise<MembershipRegistration>;
  listRegistrations(filter: ListFilter): Promise<MembershipRegistration[]>;
  findRegistration(id: string): Promise<MembershipRegistration | null>;
  updateRegistration(
    id: string,
    patch: Partial<
      Pick<
        MembershipRegistration,
        | 'status'
        | 'handledBy'
        | 'staffNote'
        | 'activatedAt'
        | 'doctorId'
        | 'branchId'
      >
    >,
  ): Promise<MembershipRegistration>;
  countActiveHouseholds(): Promise<Record<string, number>>;
  countAllActiveHouseholds(): Promise<number>;

  createSupportRequest(
    input: SupportInput,
    codePrefix: string,
  ): Promise<SupportRequest>;
  listSupportRequests(filter: ListFilter): Promise<SupportRequest[]>;
  findSupportRequest(id: string): Promise<SupportRequest | null>;
  updateSupportRequest(
    id: string,
    patch: Partial<
      Pick<SupportRequest, 'status' | 'handledBy' | 'staffNote' | 'resolvedAt'>
    >,
  ): Promise<SupportRequest>;

  // Hồ sơ công khai
  listStaffProfiles(): Promise<StaffPublicProfile[]>;
  saveStaffProfile(profile: StaffPublicProfile): Promise<StaffPublicProfile>;
  listBranchProfiles(): Promise<BranchPublicProfile[]>;
  saveBranchProfile(profile: BranchPublicProfile): Promise<BranchPublicProfile>;

  // Dữ liệu đọc từ module khác (org, engine, reception)
  listDirectoryStaff(title: string): Promise<DirectoryStaff[]>;
  findDirectoryStaff(id: string): Promise<DirectoryStaff | null>;
  listDirectoryBranches(): Promise<DirectoryBranch[]>;
  listSchedules(staffIds: string[]): Promise<ScheduleEntry[]>;
  /** Số lịch hẹn đang hoạt động theo chi nhánh và giờ bắt đầu trong ngày. */
  countAppointmentsByBranchAndStart(
    date: string,
  ): Promise<Record<string, Record<string, number>>>;
  /** Số người đang chờ tại mỗi chi nhánh hôm nay. */
  countWaitingByBranch(
    date: string,
    waitingStatuses: readonly string[],
  ): Promise<Record<string, number>>;
  /** Số lượt khám hoàn tất theo bác sĩ → bệnh nhân. */
  completedVisitsByDoctor(
    doctorIds: string[],
    completedStatus: string,
  ): Promise<Record<string, number[]>>;
  countPartners(): Promise<number>;
}
