/** Khối nội dung: đoạn văn (string), danh sách gạch đầu dòng hoặc tiêu đề mục. */
export type ContentBlock = string | { list: string[] } | { heading: string };

/** Bước của infographic/hướng dẫn/quy trình. */
export interface ContentStep {
  title: string;
  text?: string | null;
  owner?: string | null;
  duration?: string | null;
  commitment?: string | null;
}

export interface MembershipPackage {
  id: string;
  code: string;
  name: string;
  subtitle: string | null;
  tag: string | null;
  badge: string | null;
  priceAmount: number | null;
  extraMemberPrice: number | null;
  baseMembers: number;
  maxMembers: number;
  perks: string[];
  isFeatured: boolean;
  sortOrder: number;
  isActive: boolean;
}

export interface MembershipBenefit {
  id: string;
  label: string;
  values: Record<string, string>;
  sortOrder: number;
  isActive: boolean;
}

export interface StaffRef {
  id: string;
  fullName: string;
  academicTitle: string | null;
  degree: string | null;
  avatarUrl: string | null;
  gender: string | null;
}

export interface HealthContent {
  id: string;
  kind: string;
  slug: string;
  title: string;
  summary: string | null;
  topic: string | null;
  filterTopic: string | null;
  tag: string | null;
  months: string | null;
  monthNumbers: number[];
  bullets: string[];
  steps: ContentStep[];
  body: ContentBlock[];
  /** Thông tin riêng theo loại: mã quy trình, chỉ tiêu, căn cứ pháp lý, bảng hoàn tiền… */
  meta: Record<string, unknown>;
  readingMinutes: number | null;
  reviewerStaffId: string | null;
  reviewer: StaffRef | null;
  isFeatured: boolean;
  showOnHome: boolean;
  sortOrder: number;
  isPublished: boolean;
  updatedAt: Date;
}

export interface MembershipRegistration {
  id: string;
  code: string;
  packageId: string;
  packageName: string | null;
  doctorId: string | null;
  doctorName: string | null;
  branchId: string | null;
  branchName: string | null;
  memberCount: number;
  fullName: string;
  phone: string;
  note: string | null;
  userId: string | null;
  householdId?: string | null;
  paymentMethod?: string | null;
  quotedAmount: number | null;
  status: string;
  handledBy: string | null;
  staffNote: string | null;
  activatedAt: Date | null;
  createdAt: Date;
}

export interface SupportRequest {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  topic: string;
  content: string;
  userId: string | null;
  status: string;
  handledBy: string | null;
  staffNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
}

export interface PartnerFacility {
  id: string;
  type: string;
  name: string;
  organization: string | null;
  specialty: string | null;
  province: string | null;
  district: string | null;
  address: string | null;
  phone: string | null;
  workingHours: string | null;
  latitude: number | null;
  longitude: number | null;
  acceptsReferral: boolean;
  acceptsInsurance: boolean;
  open24h: boolean;
  homeDelivery: boolean;
  isActive: boolean;
}

export interface StaffPublicProfile {
  staffId: string;
  bio: string | null;
  languages: string[];
  expertise: string[];
  practiceSinceYear: number | null;
  familyCapacity: number | null;
  isAcceptingFamilies: boolean;
  isListed: boolean;
  fiveStarRate?: number | null;
  /** Đã được Nhân sự duyệt (hồ sơ cá nhân trang 60–61) */
  specialtyLevel?: string | null;
  specialtyGroup?: string | null;
  focusAreas?: string[];
}

export interface BranchPublicProfile {
  branchId: string;
  region: string | null;
  serviceArea: string | null;
  latitude: number | null;
  longitude: number | null;
}

/** Bác sĩ/điều dưỡng đang hoạt động kèm phân công chi nhánh/chuyên khoa (dữ liệu org). */
export interface DirectoryStaff extends StaffRef {
  title: string;
  assignments: Array<{
    branchId: string;
    branchName: string | null;
    specialtyId: string | null;
    specialtyName: string | null;
    isPrimary: boolean;
  }>;
}

/** Chi nhánh đang hoạt động (dữ liệu org). */
export interface DirectoryBranch {
  id: string;
  code: string;
  name: string;
  hotline: string | null;
  email: string | null;
  province: string | null;
  district: string | null;
  addressDetail: string | null;
  googleMapUrl: string | null;
  workingDays: string[] | null;
  openTime: string;
  closeTime: string;
}

export interface ScheduleEntry {
  staffId: string;
  branchId: string;
  branchName: string | null;
  dayOfWeek: string;
  shiftName: string;
  startTime: string;
  endTime: string;
}

export interface ListFilter {
  kind?: string;
  topic?: string;
  onlyPublished?: boolean;
  onlyActive?: boolean;
  showOnHome?: boolean;
  status?: string;
  type?: string;
  province?: string;
  search?: string;
}
