import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { Icd10OrmEntity } from '../../../medical/infrastructure/database/icd10.entity';
import { MedicationOrmEntity } from '../../../medical/infrastructure/database/medication.entity';
import { MEDICAL_RECORD_STATUS } from '../../domain/constants/clinical.constants';
import type { AllergenType, AllergySeverity, MedicalRecordStatus } from '../../domain/constants/clinical.constants';
import type {
  ClinicalVisitRef,
  Icd10Ref,
  MedicalRecord,
  MedicationRef,
  PatientAllergy,
  PatientClinicalHistory,
  Prescription,
} from '../../domain/entities/clinical.models';
import type { IClinicalRepository } from '../../domain/repositories/clinical.repository.interface';
import { MedicalRecordDiagnosisOrmEntity } from '../database/medical-record-diagnosis.entity';
import { MedicalRecordOrmEntity } from '../database/medical-record.entity';
import { PatientAllergyOrmEntity } from '../database/patient-allergy.entity';
import { PrescriptionItemOrmEntity } from '../database/prescription-item.entity';
import { PrescriptionOrmEntity } from '../database/prescription.entity';

const toAllergy = (e: PatientAllergyOrmEntity): PatientAllergy => ({
  id: e.id,
  patientId: e.patientId,
  allergen: e.allergen,
  allergenType: e.allergenType as AllergenType,
  reaction: e.reaction,
  severity: e.severity as AllergySeverity | null,
  note: e.note,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

const toRecord = (e: MedicalRecordOrmEntity): MedicalRecord => ({
  id: e.id,
  visitId: e.visitId,
  patientId: e.patientId,
  doctorId: e.doctorId,
  subjective: e.subjective,
  objective: e.objective,
  assessment: e.assessment,
  plan: e.plan,
  advice: e.advice,
  followUpDate: e.followUpDate,
  followUpNote: e.followUpNote,
  status: e.status as MedicalRecordStatus,
  finalizedAt: e.finalizedAt,
  finalizedByUserId: e.finalizedByUserId,
  diagnoses: (e.diagnoses ?? []).map((d) => ({
    id: d.id,
    icd10Id: d.icd10Id,
    code: d.code,
    name: d.name,
    isPrimary: d.isPrimary,
    note: d.note,
    sortOrder: d.sortOrder,
  })),
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
  visitCode: e.visit?.visitCode,
  doctorName: e.doctor?.fullName ?? null,
});

const toPrescription = (e: PrescriptionOrmEntity): Prescription => ({
  id: e.id,
  visitId: e.visitId,
  patientId: e.patientId,
  doctorId: e.doctorId,
  note: e.note,
  items: (e.items ?? []).map((i) => ({
    id: i.id,
    medicationId: i.medicationId,
    medicationName: i.medicationName,
    activeIngredient: i.activeIngredient,
    concentration: i.concentration,
    unit: i.unit,
    quantity: Number(i.quantity),
    dosage: i.dosage,
    days: i.days,
    route: i.route,
    note: i.note,
    allergyOverrideReason: i.allergyOverrideReason,
    sortOrder: i.sortOrder,
  })),
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

@Injectable()
export class ClinicalRepository implements IClinicalRepository {
  constructor(
    @InjectRepository(PatientOrmEntity) private readonly patients: Repository<PatientOrmEntity>,
    @InjectRepository(PatientVisitOrmEntity) private readonly visits: Repository<PatientVisitOrmEntity>,
    @InjectRepository(PatientAllergyOrmEntity) private readonly allergies: Repository<PatientAllergyOrmEntity>,
    @InjectRepository(MedicalRecordOrmEntity) private readonly records: Repository<MedicalRecordOrmEntity>,
    @InjectRepository(PrescriptionOrmEntity) private readonly prescriptions: Repository<PrescriptionOrmEntity>,
    @InjectRepository(Icd10OrmEntity) private readonly icd10: Repository<Icd10OrmEntity>,
    @InjectRepository(MedicationOrmEntity) private readonly medications: Repository<MedicationOrmEntity>,
  ) {}

  async findVisit(visitId: string): Promise<ClinicalVisitRef | null> {
    const visit = await this.visits.findOne({
      where: { id: visitId },
      select: { id: true, patientId: true, status: true, currentDoctorId: true },
    });
    return visit
      ? { id: visit.id, patientId: visit.patientId, status: visit.status, currentDoctorId: visit.currentDoctorId }
      : null;
  }

  async findPatientHistory(patientId: string): Promise<PatientClinicalHistory | null> {
    // medical_history / family_history là cột select:false nên phải chọn tường minh
    const row = await this.patients
      .createQueryBuilder('patient')
      .select(['patient.id'])
      .addSelect(['patient.medicalHistory', 'patient.familyHistory'])
      .where('patient.id = :patientId', { patientId })
      .getOne();
    return row ? { id: row.id, medicalHistory: row.medicalHistory ?? null, familyHistory: row.familyHistory ?? null } : null;
  }

  async updatePatientHistory(
    patientId: string,
    history: Partial<Pick<PatientClinicalHistory, 'medicalHistory' | 'familyHistory'>>,
  ): Promise<PatientClinicalHistory> {
    await this.patients.update({ id: patientId }, history);
    return (await this.findPatientHistory(patientId))!;
  }

  async listAllergies(patientId: string): Promise<PatientAllergy[]> {
    const rows = await this.allergies.find({ where: { patientId }, order: { createdAt: 'ASC' } });
    return rows.map(toAllergy);
  }

  async findAllergy(patientId: string, allergyId: string): Promise<PatientAllergy | null> {
    const row = await this.allergies.findOne({ where: { id: allergyId, patientId } });
    return row ? toAllergy(row) : null;
  }

  async saveAllergy(allergy: Omit<PatientAllergy, 'id'> & { id?: string }): Promise<PatientAllergy> {
    const saved = await this.allergies.save(this.allergies.create(allergy));
    return toAllergy(saved);
  }

  async deleteAllergy(allergyId: string): Promise<void> {
    await this.allergies.delete({ id: allergyId });
  }

  private async loadRecord(where: { id?: string; visitId?: string }): Promise<MedicalRecord | null> {
    const row = await this.records.findOne({
      where,
      relations: { diagnoses: true, doctor: true, visit: true },
    });
    return row ? toRecord(row) : null;
  }

  findRecordByVisit(visitId: string): Promise<MedicalRecord | null> {
    return this.loadRecord({ visitId });
  }

  async saveRecord(record: MedicalRecord, options: { replaceDiagnoses: boolean }): Promise<MedicalRecord> {
    const id = await this.records.manager.transaction(async (manager) => {
      const { diagnoses, visitCode, doctorName, createdAt, updatedAt, ...columns } = record;
      const saved = await manager.save(MedicalRecordOrmEntity, manager.create(MedicalRecordOrmEntity, columns));
      if (options.replaceDiagnoses) {
        await manager.delete(MedicalRecordDiagnosisOrmEntity, { medicalRecordId: saved.id });
        if (diagnoses.length > 0) {
          await manager.save(
            MedicalRecordDiagnosisOrmEntity,
            diagnoses.map(({ id: _id, ...d }) => manager.create(MedicalRecordDiagnosisOrmEntity, { ...d, medicalRecordId: saved.id })),
          );
        }
      }
      return saved.id;
    });
    return (await this.loadRecord({ id }))!;
  }

  async listRecordsByPatient(patientId: string, options: { finalizedOnly: boolean }): Promise<MedicalRecord[]> {
    const rows = await this.records.find({
      where: options.finalizedOnly ? { patientId, status: MEDICAL_RECORD_STATUS.FINALIZED } : { patientId },
      relations: { diagnoses: true, doctor: true, visit: true },
      order: { createdAt: 'DESC' },
    });
    return rows.map(toRecord);
  }

  private async loadPrescription(where: { id?: string; visitId?: string }): Promise<Prescription | null> {
    const row = await this.prescriptions.findOne({ where, relations: { items: true } });
    return row ? toPrescription(row) : null;
  }

  findPrescriptionByVisit(visitId: string): Promise<Prescription | null> {
    return this.loadPrescription({ visitId });
  }

  async savePrescription(prescription: Prescription): Promise<Prescription> {
    const id = await this.prescriptions.manager.transaction(async (manager) => {
      const { items, createdAt, updatedAt, ...columns } = prescription;
      const saved = await manager.save(PrescriptionOrmEntity, manager.create(PrescriptionOrmEntity, columns));
      await manager.delete(PrescriptionItemOrmEntity, { prescriptionId: saved.id });
      if (items.length > 0) {
        await manager.save(
          PrescriptionItemOrmEntity,
          items.map(({ id: _id, ...item }) => manager.create(PrescriptionItemOrmEntity, { ...item, prescriptionId: saved.id })),
        );
      }
      return saved.id;
    });
    return (await this.loadPrescription({ id }))!;
  }

  async findActiveIcd10ByIds(ids: string[]): Promise<Icd10Ref[]> {
    const rows = await this.icd10.find({ where: { id: In(ids), isActive: true } });
    return rows.map((r) => ({ id: r.id, code: r.code, name: r.name }));
  }

  async findActiveMedicationsByIds(ids: string[]): Promise<MedicationRef[]> {
    const rows = await this.medications.find({ where: { id: In(ids), isActive: true } });
    return rows.map((m) => ({
      id: m.id,
      name: m.name,
      activeIngredient: m.activeIngredient,
      concentration: m.concentration,
      unit: m.unit,
      routeOfAdministration: m.routeOfAdministration,
    }));
  }
}
