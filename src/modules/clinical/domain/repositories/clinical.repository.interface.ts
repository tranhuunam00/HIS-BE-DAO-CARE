import type {
  ClinicalVisitRef,
  Icd10Ref,
  MedicalRecord,
  MedicationRef,
  PatientAllergy,
  PatientClinicalHistory,
  Prescription,
} from '../entities/clinical.models';

export const IClinicalRepositoryToken = 'IClinicalRepository';

export interface IClinicalRepository {
  findVisit(visitId: string): Promise<ClinicalVisitRef | null>;

  findPatientHistory(patientId: string): Promise<PatientClinicalHistory | null>;
  updatePatientHistory(
    patientId: string,
    history: Partial<Pick<PatientClinicalHistory, 'medicalHistory' | 'familyHistory'>>,
  ): Promise<PatientClinicalHistory>;

  listAllergies(patientId: string): Promise<PatientAllergy[]>;
  findAllergy(patientId: string, allergyId: string): Promise<PatientAllergy | null>;
  saveAllergy(allergy: Omit<PatientAllergy, 'id'> & { id?: string }): Promise<PatientAllergy>;
  deleteAllergy(allergyId: string): Promise<void>;

  findRecordByVisit(visitId: string): Promise<MedicalRecord | null>;
  /** Lưu bệnh án; replaceDiagnoses = true thì thay toàn bộ danh sách chẩn đoán (trong 1 transaction). */
  saveRecord(record: MedicalRecord, options: { replaceDiagnoses: boolean }): Promise<MedicalRecord>;
  listRecordsByPatient(patientId: string, options: { finalizedOnly: boolean }): Promise<MedicalRecord[]>;

  findPrescriptionByVisit(visitId: string): Promise<Prescription | null>;
  /** Lưu đơn thuốc và thay toàn bộ dòng thuốc (trong 1 transaction). */
  savePrescription(prescription: Prescription): Promise<Prescription>;

  findActiveIcd10ByIds(ids: string[]): Promise<Icd10Ref[]>;
  findActiveMedicationsByIds(ids: string[]): Promise<MedicationRef[]>;
}

/** Lịch tái khám đã tạo tự động khi hoàn tất bệnh án. */
export interface FollowUpAppointmentRef {
  id: string;
  appointmentCode: string;
  appointmentDate: string;
  startTime: string;
}

export const IFollowUpSchedulerToken = 'IFollowUpScheduler';

/** Tạo lịch hẹn tái khám (cổng sang phân hệ lịch hẹn). null = không tạo được (đã có lịch, kín lịch...). */
export interface IFollowUpScheduler {
  scheduleFollowUp(input: {
    visitId: string;
    patientId: string;
    doctorId: string | null;
    followUpDate: string;
    followUpNote: string | null;
    recordId: string;
  }): Promise<FollowUpAppointmentRef | null>;
}
