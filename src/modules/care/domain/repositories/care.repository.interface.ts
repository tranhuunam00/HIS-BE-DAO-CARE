import type {
  AlertKind,
  AlertStatus,
  ReferralStatus,
  VitalType,
} from '../constants/care.constants';
import type {
  CareAlert,
  HomeVital,
  Household,
  HouseholdMember,
  MedicalRecordBrief,
  MedicationIntake,
  PatientBrief,
  PersonRef,
  PrescribedMedication,
  Referral,
  ScreeningResult,
  Vaccination,
  VisitBrief,
} from '../entities/care.models';

export const ICareRepositoryToken = 'ICareRepository';
export const ICareAccessToken = 'ICareAccess';
export const ICareClockToken = 'ICareClock';

export type HouseholdInput = Omit<
  Household,
  'id' | 'members' | 'branch' | 'primaryDoctor' | 'primaryNurse' | 'createdAt'
>;
export type MemberInput = Omit<HouseholdMember, 'id' | 'patient'>;
export type VitalInput = Omit<HomeVital, 'id'>;
export type AlertInput = Omit<CareAlert, 'id' | 'createdAt' | 'patient'>;
export type ReferralInput = Omit<
  Referral,
  'id' | 'createdAt' | 'patient' | 'fromDoctor' | 'branch'
>;
export type VaccinationInput = Omit<Vaccination, 'id' | 'createdAt'>;
export type ScreeningInput = Omit<ScreeningResult, 'id' | 'createdAt'>;
export type IntakeInput = Omit<MedicationIntake, 'id'>;

export interface AlertFilter {
  patientIds?: string[];
  statuses?: AlertStatus[];
  kind?: AlertKind;
}

export interface ReferralFilter {
  patientIds?: string[];
  branchId?: string;
  statuses?: ReferralStatus[];
}

/** Lưu trữ module Care. */
export interface ICareRepository {
  // Hộ gia đình
  findHouseholdById(id: string): Promise<Household | null>;
  findHouseholdByPatient(patientId: string): Promise<Household | null>;
  listHouseholds(filter: { branchId?: string }): Promise<Household[]>;
  createHousehold(input: HouseholdInput): Promise<Household>;
  updateHousehold(id: string, patch: Partial<HouseholdInput>): Promise<void>;
  countHouseholds(): Promise<number>;
  findMember(id: string): Promise<HouseholdMember | null>;
  findMemberByPatient(patientId: string): Promise<HouseholdMember | null>;
  addMember(input: MemberInput): Promise<HouseholdMember>;
  updateMember(id: string, patch: Partial<MemberInput>): Promise<void>;
  removeMember(id: string): Promise<void>;

  // Người bệnh, nhân viên
  getPatient(id: string): Promise<PatientBrief | null>;
  getStaffByUserId(
    userId: string,
  ): Promise<(PersonRef & { title?: string | null }) | null>;
  /** Định mức hộ của bác sĩ (hồ sơ công khai), null nếu chưa đặt */
  getFamilyCapacity(staffId: string): Promise<number | null>;
  /** Định mức + số hộ đang được bác sĩ phụ trách (households.primary_doctor_id) – mục 2.2 */
  getFamilyQuota(staffId: string): Promise<{ isAccepting: boolean; capacity: number | null; assigned: number }>;

  // Chỉ số tại nhà
  createVital(input: VitalInput): Promise<HomeVital>;
  listVitals(
    patientId: string,
    filter: { type?: VitalType; from?: Date; limit?: number },
  ): Promise<HomeVital[]>;
  /** Lần đo mới nhất mỗi loại của từng người */
  latestVitals(patientIds: string[]): Promise<HomeVital[]>;

  // Cảnh báo
  createAlert(input: AlertInput): Promise<CareAlert>;
  getAlert(id: string): Promise<CareAlert | null>;
  listAlerts(filter: AlertFilter): Promise<CareAlert[]>;
  updateAlert(id: string, patch: Partial<AlertInput>): Promise<void>;

  // Chuyển tuyến
  /** Các mã phiếu đã có với tiền tố tháng (vd: CT-2612). */
  listReferralCodesWithPrefix(prefix: string): Promise<string[]>;
  createReferral(input: ReferralInput): Promise<Referral>;
  getReferral(id: string): Promise<Referral | null>;
  getReferralByToken(token: string): Promise<Referral | null>;
  listReferrals(filter: ReferralFilter): Promise<Referral[]>;
  updateReferral(id: string, patch: Partial<ReferralInput>): Promise<void>;

  // Tiêm chủng, sàng lọc, uống thuốc
  listVaccinations(patientIds: string[]): Promise<Vaccination[]>;
  getVaccination(id: string): Promise<Vaccination | null>;
  createVaccination(input: VaccinationInput): Promise<Vaccination>;
  deleteVaccination(id: string): Promise<void>;
  listScreenings(patientIds: string[]): Promise<ScreeningResult[]>;
  createScreening(input: ScreeningInput): Promise<ScreeningResult>;
  listIntakes(
    patientId: string,
    from: string,
    to: string,
  ): Promise<MedicationIntake[]>;
  findIntake(
    patientId: string,
    medicationName: string,
    doseDate: string,
    slot: string,
  ): Promise<MedicationIntake | null>;
  createIntake(input: IntakeInput): Promise<MedicationIntake>;
  deleteIntake(id: string): Promise<void>;

  // Đọc dữ liệu lâm sàng (Gói A)
  listVisits(patientIds: string[], since?: Date): Promise<VisitBrief[]>;
  listMedicalRecords(patientIds: string[]): Promise<MedicalRecordBrief[]>;
  currentMedications(patientId: string): Promise<PrescribedMedication[]>;
  getAllergies(patientId: string): Promise<string[]>;
  listSymptomAttachments?(
    patientId: string,
  ): Promise<Array<{ appointmentId: string; appointmentDate: string; notes: string | null; images: string[] }>>;
}

/** Quyền truy cập hồ sơ (cài đặt: PatientAccessService). */
export interface ICareAccess {
  isPatient(user?: { sub: string; roleName?: string | null } | null): boolean;
  assertCanAccessPatient(
    user: { sub: string; roleName?: string | null } | undefined,
    patientId: string | null | undefined,
  ): Promise<void>;
  getOwnedPatientIds(user: {
    sub: string;
    roleName?: string | null;
  }): Promise<string[]>;
}

export interface ICareClock {
  now(): Date;
}
