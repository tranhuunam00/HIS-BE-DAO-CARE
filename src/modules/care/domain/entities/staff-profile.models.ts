import type {
  ProfileRequestStatus,
  ProfileSection,
} from '../constants/staff-profile.constants';

export interface WorkplaceEntry {
  name: string;
  role?: string | null;
  schedule?: string | null;
}

export interface LicenseInfo {
  certificateNumber: string;
  issuedDate: string;
  expiryDate: string | null;
  issuedBy: string;
  scopeOfPractice: string;
  signatureScanUrl: string | null;
}

export interface StaffAssignmentView {
  id: string;
  branchId: string;
  branchName: string | null;
  specialtyId: string | null;
  isPrimary: boolean;
}

/** Hồ sơ cá nhân nhân viên: phần nhân sự quản lý + phần tự cập nhật + phần công khai. */
export interface StaffSelfProfile {
  id: string;
  userId: string | null;
  staffCode: string;
  fullName: string;
  dateOfBirth: string | null;
  gender: string | null;
  title: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  nickname: string | null;
  avatarUrl: string | null;
  academicTitle: string | null;
  degree: string | null;
  updatedAt: Date;
  certificate: LicenseInfo | null;
  assignments: StaffAssignmentView[];
  public: {
    bio: string | null;
    languages: string[];
    expertise: string[];
    practiceSinceYear: number | null;
    isAcceptingFamilies: boolean;
    familyCapacity: number | null;
    specialtyLevel: string | null;
    trainingInstitution: string | null;
    graduationYear: number | null;
    specialtyGroup: string | null;
    focusAreas: string[];
    otherWorkplaces: WorkplaceEntry[];
  };
}

/** Phần nhân viên tự cập nhật ngay (mục 01, 03, ảnh đại diện, giới thiệu). */
export interface SelfProfilePatch {
  phone?: string;
  email?: string | null;
  address?: string | null;
  nickname?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  languages?: string[];
  expertise?: string[];
  practiceSinceYear?: number | null;
  isAcceptingFamilies?: boolean;
  otherWorkplaces?: WorkplaceEntry[];
}

export interface AcademicPayload {
  academicTitle: string | null;
  degree: string | null;
  specialtyLevel: string | null;
  trainingInstitution: string | null;
  graduationYear: number | null;
  documentUrls?: string[];
}
export interface SpecialtyPayload {
  specialtyGroup: string;
  focusAreas: string[];
}
export interface LicensePayload {
  certificateNumber: string;
  issuedDate: string;
  issuedBy: string;
  scopeOfPractice: string;
  documentUrl?: string | null;
}
export type ProfilePayload =
  | AcademicPayload
  | SpecialtyPayload
  | LicensePayload
  | SelfProfilePatch;

export interface ProfileChangeRequest {
  id: string;
  staffId: string;
  staffName?: string | null;
  staffCode?: string | null;
  section: ProfileSection;
  payload: ProfilePayload;
  previous: ProfilePayload | null;
  status: ProfileRequestStatus;
  requestedAt: Date;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: Date | null;
  reviewNote: string | null;
}
