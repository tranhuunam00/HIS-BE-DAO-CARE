import type { AllergenType, AllergySeverity, MedicalRecordStatus } from '../constants/clinical.constants';

export interface PatientAllergy {
  id: string;
  patientId: string;
  allergen: string;
  allergenType: AllergenType;
  reaction: string | null;
  severity: AllergySeverity | null;
  note: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface PatientClinicalHistory {
  id: string;
  medicalHistory: string | null;
  familyHistory: string | null;
}

/** Thông tin lượt khám mà module bệnh án cần. */
export interface ClinicalVisitRef {
  id: string;
  patientId: string;
  status: string;
  currentDoctorId: string | null;
}

export interface MedicalRecordDiagnosis {
  id?: string;
  icd10Id: string | null;
  code: string | null;
  name: string;
  isPrimary: boolean;
  note: string | null;
  sortOrder: number;
}

export interface MedicalRecord {
  id?: string;
  visitId: string;
  patientId: string;
  doctorId: string | null;
  subjective: string | null;
  objective: string | null;
  assessment: string | null;
  plan: string | null;
  advice: string | null;
  followUpDate: string | null;
  followUpNote: string | null;
  status: MedicalRecordStatus;
  finalizedAt: Date | null;
  finalizedByUserId: string | null;
  diagnoses: MedicalRecordDiagnosis[];
  createdAt?: Date;
  updatedAt?: Date;
  /** Có khi lấy danh sách theo bệnh nhân */
  visitCode?: string;
  doctorName?: string | null;
}

export interface PrescriptionItem {
  id?: string;
  medicationId: string | null;
  medicationName: string;
  activeIngredient: string | null;
  concentration: string | null;
  unit: string | null;
  quantity: number;
  dosage: string | null;
  days: number | null;
  route: string | null;
  note: string | null;
  allergyOverrideReason: string | null;
  sortOrder: number;
}

export interface Prescription {
  id?: string;
  visitId: string;
  patientId: string;
  doctorId: string | null;
  note: string | null;
  items: PrescriptionItem[];
  createdAt?: Date;
  updatedAt?: Date;
}

export interface Icd10Ref {
  id: string;
  code: string;
  name: string;
}

export interface MedicationRef {
  id: string;
  name: string;
  activeIngredient: string;
  concentration: string;
  unit: string;
  routeOfAdministration: string;
}
