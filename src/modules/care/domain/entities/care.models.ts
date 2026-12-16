import type {
  AlertKind,
  AlertStatus,
  CounterSource,
  HouseholdAccess,
  HouseholdRelation,
  IntakeSlot,
  ReferralPriority,
  ReferralStatus,
  RiskTier,
  ScreeningLevel,
  VaccinationSource,
  VitalSource,
  VitalType,
} from '../constants/care.constants';

export interface PersonRef {
  id: string;
  fullName: string;
}

export interface PatientBrief {
  id: string;
  patientCode: string;
  fullName: string;
  dob: string | null;
  gender: string;
  phone: string;
  avatarUrl?: string | null;
}

export interface HouseholdMember {
  id: string;
  householdId: string;
  patientId: string | null;
  /** Người thân không có hồ sơ (vd đã mất) – chỉ dùng cho cây phả hệ */
  displayName: string | null;
  relation: HouseholdRelation;
  access: HouseholdAccess;
  isDeceased: boolean;
  note: string | null;
  bpThresholdSys: number | null;
  bpThresholdDia: number | null;
  glucoseThreshold: number | null;
  dischargedAt: string | null;
  patient?: PatientBrief | null;
}

export interface Household {
  id: string;
  code: string;
  name: string;
  branchId: string | null;
  primaryDoctorId: string | null;
  primaryNurseId: string | null;
  environmentNote: string | null;
  createdAt?: Date;
  members: HouseholdMember[];
  branch?: { id: string; name: string; hotline?: string | null } | null;
  primaryDoctor?:
    | (PersonRef & { title?: string | null; avatarUrl?: string | null })
    | null;
  primaryNurse?:
    | (PersonRef & { title?: string | null; avatarUrl?: string | null })
    | null;
}

export interface HomeVital {
  id: string;
  patientId: string;
  type: VitalType;
  systolic: number | null;
  diastolic: number | null;
  value: number | null;
  unit: string;
  source: VitalSource;
  isAbnormal: boolean;
  measuredAt: Date;
  note: string | null;
}

export interface CareAlert {
  id: string;
  patientId: string;
  householdId: string | null;
  level: RiskTier;
  kind: AlertKind;
  message: string;
  status: AlertStatus;
  slaDueAt: Date | null;
  handledAt: Date | null;
  handledByName: string | null;
  note: string | null;
  createdAt: Date;
  patient?: PatientBrief | null;
}

export interface ReferralAttachment {
  label: string;
  date?: string | null;
  kind?: string | null;
  url?: string | null;
}

export interface ReferralAccessLog {
  at: string;
  action: string;
  ip?: string | null;
}

export interface Referral {
  id: string;
  code: string;
  patientId: string;
  visitId: string | null;
  branchId: string | null;
  fromDoctorId: string | null;
  specialty: string;
  partnerFacilityId: string | null;
  partnerName: string;
  priority: ReferralPriority;
  reason: string;
  diagnosisCodes: string[];
  currentMedications: string | null;
  attachments: ReferralAttachment[];
  status: ReferralStatus;
  accessToken: string;
  accessExpiresAt: Date;
  otpCode: string;
  counterDiagnosis: string | null;
  counterTreatment: string | null;
  counterRecommendation: string | null;
  counterAttachmentUrl: string | null;
  counterSource: CounterSource | null;
  counterAt: Date | null;
  reviewedAt: Date | null;
  reviewedByName: string | null;
  reviewNote: string | null;
  remindedAt: Date | null;
  accessLog: ReferralAccessLog[];
  createdAt: Date;
  patient?: PatientBrief | null;
  fromDoctor?: (PersonRef & { title?: string | null }) | null;
  branch?: { id: string; name: string; hotline?: string | null } | null;
}

export interface Vaccination {
  id: string;
  patientId: string;
  vaccineCode: string;
  vaccineName: string;
  doseNo: number;
  administeredAt: string;
  place: string | null;
  source: VaccinationSource;
  createdAt: Date;
}

export interface ScreeningResult {
  id: string;
  patientId: string;
  toolId: string;
  toolName: string;
  score: number | null;
  level: ScreeningLevel;
  summary: string;
  answers: Record<string, unknown>;
  createdAt: Date;
}

export interface MedicationIntake {
  id: string;
  patientId: string;
  medicationName: string;
  doseDate: string;
  slot: IntakeSlot;
  takenAt: Date;
}

/** Lượt khám rút gọn dùng cho dòng thời gian và chỉ số chất lượng. */
export interface VisitBrief {
  id: string;
  patientId: string;
  visitCode: string;
  createdAt: Date;
  status: string;
  doctorId: string | null;
  doctorName: string | null;
  branchName: string | null;
  symptoms: string | null;
  diagnosis: string | null;
  bloodPressure: string | null;
  pulse: number | null;
  spo2: number | null;
  weight: number | null;
  height: number | null;
}

export interface MedicalRecordBrief {
  id: string;
  visitId: string;
  patientId: string;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  status: string;
  followUpDate: string | null;
  diagnoses: Array<{ code: string | null; name: string; isPrimary: boolean }>;
  updatedAt: Date;
}

export interface PrescribedMedication {
  name: string;
  instruction: string | null;
  prescribedAt: Date;
}
