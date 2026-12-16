import type {
  ProfileRequestStatus,
  ProfileSection,
} from '../constants/staff-profile.constants';
import type {
  AcademicPayload,
  LicensePayload,
  ProfileChangeRequest,
  ProfilePayload,
  SelfProfilePatch,
  SpecialtyPayload,
  StaffSelfProfile,
} from '../entities/staff-profile.models';

export const IStaffProfileRepositoryToken = 'IStaffProfileRepository';

export interface NewProfileRequest {
  staffId: string;
  section: ProfileSection;
  payload: ProfilePayload;
  previous: ProfilePayload | null;
  requestedAt: Date;
}

export interface ProfileRequestReview {
  status: ProfileRequestStatus;
  reviewedById: string | null;
  reviewedByName: string | null;
  reviewedAt: Date;
  reviewNote: string | null;
}

export interface IStaffProfileRepository {
  findStaffIdByUserId(userId: string): Promise<string | null>;
  getProfile(staffId: string): Promise<StaffSelfProfile | null>;
  /** Cập nhật phần tự quản lý (bảng staff + staff_public_profiles). */
  updateSelf(staffId: string, patch: SelfProfilePatch): Promise<void>;

  listRequests(filter: {
    staffId?: string;
    status?: ProfileRequestStatus;
  }): Promise<ProfileChangeRequest[]>;
  getRequest(id: string): Promise<ProfileChangeRequest | null>;
  createRequest(input: NewProfileRequest): Promise<ProfileChangeRequest>;
  updateRequest(id: string, review: ProfileRequestReview): Promise<void>;

  applyAcademic(staffId: string, p: AcademicPayload): Promise<void>;
  applySpecialty(staffId: string, p: SpecialtyPayload): Promise<void>;
  applyLicense(
    staffId: string,
    p: LicensePayload & { expiryDate: string | null },
  ): Promise<void>;
  /** Số giấy phép đã gán cho nhân viên khác. */
  isLicenseNumberTaken(number: string, exceptStaffId: string): Promise<boolean>;
}
