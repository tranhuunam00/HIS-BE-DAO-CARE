import type {
  ClinicalVisitRef,
  Icd10Ref,
  MedicalRecord,
  MedicationRef,
  PatientAllergy,
  PatientClinicalHistory,
  Prescription,
} from '../../../domain/entities/clinical.models';
import type { IClinicalRepository } from '../../../domain/repositories/clinical.repository.interface';
import { MEDICAL_RECORD_STATUS } from '../../../domain/constants/clinical.constants';

/** Repository trong bộ nhớ cho unit test use case (không cần DB). */
export class FakeClinicalRepository implements IClinicalRepository {
  visits = new Map<string, ClinicalVisitRef>();
  patients = new Map<string, PatientClinicalHistory>();
  allergies: PatientAllergy[] = [];
  records = new Map<string, MedicalRecord>();
  prescriptions = new Map<string, Prescription>();
  icd10: Icd10Ref[] = [];
  medications: MedicationRef[] = [];
  private seq = 0;

  private nextId(prefix: string) {
    this.seq += 1;
    return `${prefix}-${this.seq}`;
  }

  async findVisit(visitId: string) {
    return this.visits.get(visitId) ?? null;
  }

  async findPatientHistory(patientId: string) {
    return this.patients.get(patientId) ?? null;
  }

  async updatePatientHistory(patientId: string, history: Partial<PatientClinicalHistory>) {
    const updated = { ...this.patients.get(patientId)!, ...history };
    this.patients.set(patientId, updated);
    return updated;
  }

  async listAllergies(patientId: string) {
    return this.allergies.filter((a) => a.patientId === patientId);
  }

  async findAllergy(patientId: string, allergyId: string) {
    return this.allergies.find((a) => a.id === allergyId && a.patientId === patientId) ?? null;
  }

  async saveAllergy(allergy: Omit<PatientAllergy, 'id'> & { id?: string }) {
    const saved = { ...allergy, id: allergy.id ?? this.nextId('allergy') } as PatientAllergy;
    this.allergies = [...this.allergies.filter((a) => a.id !== saved.id), saved];
    return saved;
  }

  async deleteAllergy(allergyId: string) {
    this.allergies = this.allergies.filter((a) => a.id !== allergyId);
  }

  async findRecordByVisit(visitId: string) {
    const record = this.records.get(visitId);
    return record ? structuredClone(record) : null;
  }

  async saveRecord(record: MedicalRecord, options: { replaceDiagnoses: boolean }) {
    const previous = this.records.get(record.visitId);
    const diagnoses = options.replaceDiagnoses
      ? record.diagnoses.map((d) => ({ ...d, id: this.nextId('dx') }))
      : (previous?.diagnoses ?? []);
    const saved: MedicalRecord = { ...record, id: record.id ?? this.nextId('record'), diagnoses };
    this.records.set(record.visitId, saved);
    return structuredClone(saved);
  }

  async listRecordsByPatient(patientId: string, options: { finalizedOnly: boolean }) {
    return [...this.records.values()].filter(
      (r) => r.patientId === patientId && (!options.finalizedOnly || r.status === MEDICAL_RECORD_STATUS.FINALIZED),
    );
  }

  async findPrescriptionByVisit(visitId: string) {
    const p = this.prescriptions.get(visitId);
    return p ? structuredClone(p) : null;
  }

  async savePrescription(prescription: Prescription) {
    const saved: Prescription = {
      ...prescription,
      id: prescription.id ?? this.nextId('rx'),
      items: prescription.items.map((i) => ({ ...i, id: this.nextId('rxi') })),
    };
    this.prescriptions.set(prescription.visitId, saved);
    return structuredClone(saved);
  }

  async findActiveIcd10ByIds(ids: string[]) {
    return this.icd10.filter((i) => ids.includes(i.id));
  }

  async findActiveMedicationsByIds(ids: string[]) {
    return this.medications.filter((m) => ids.includes(m.id));
  }
}
