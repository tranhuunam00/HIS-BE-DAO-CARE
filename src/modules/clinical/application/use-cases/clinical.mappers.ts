import { MEDICAL_RECORD_NEW_STATUS } from '../../domain/constants/clinical.constants';
import type {
  ClinicalVisitRef,
  MedicalRecord,
  PatientAllergy,
  Prescription,
} from '../../domain/entities/clinical.models';
import { getEditBlockReason } from '../../domain/policies/medical-record.policy';
import type {
  AllergyResponseDto,
  MedicalRecordResponseDto,
  PrescriptionResponseDto,
} from '../dtos/clinical.dto';

export function toAllergyDto(allergy: PatientAllergy): AllergyResponseDto {
  return {
    id: allergy.id,
    patientId: allergy.patientId,
    allergen: allergy.allergen,
    allergenType: allergy.allergenType,
    reaction: allergy.reaction,
    severity: allergy.severity,
    note: allergy.note,
  };
}

export function toPrescriptionDto(visitId: string, prescription: Prescription | null): PrescriptionResponseDto | null {
  if (!prescription) return null;
  return {
    id: prescription.id ?? null,
    visitId,
    note: prescription.note,
    items: [...prescription.items]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        id: item.id!,
        medicationId: item.medicationId,
        medicationName: item.medicationName,
        activeIngredient: item.activeIngredient,
        concentration: item.concentration,
        unit: item.unit,
        quantity: Number(item.quantity),
        dosage: item.dosage,
        days: item.days,
        route: item.route,
        note: item.note,
        allergyOverrideReason: item.allergyOverrideReason,
      })),
  };
}

/**
 * Bệnh án của lượt khám. Khi chưa có bệnh án (record = null) trả về khung trống trạng thái NEW
 * để màn hình bác sĩ mở form mà không phải xử lý 404.
 */
export function toMedicalRecordDto(
  visit: ClinicalVisitRef,
  record: MedicalRecord | null,
  prescription: Prescription | null,
): MedicalRecordResponseDto {
  const editable = getEditBlockReason(visit.status, record?.status) === null;
  return {
    id: record?.id ?? null,
    visitId: visit.id,
    visitCode: record?.visitCode,
    patientId: visit.patientId,
    doctorId: record?.doctorId ?? visit.currentDoctorId,
    doctorName: record?.doctorName ?? null,
    status: record?.status ?? MEDICAL_RECORD_NEW_STATUS,
    editable,
    subjective: record?.subjective ?? null,
    objective: record?.objective ?? null,
    assessment: record?.assessment ?? null,
    plan: record?.plan ?? null,
    advice: record?.advice ?? null,
    followUpDate: record?.followUpDate ?? null,
    followUpNote: record?.followUpNote ?? null,
    finalizedAt: record?.finalizedAt ?? null,
    diagnoses: [...(record?.diagnoses ?? [])]
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((d) => ({
        id: d.id!,
        icd10Id: d.icd10Id,
        code: d.code,
        name: d.name,
        isPrimary: d.isPrimary,
        note: d.note,
      })),
    prescription: toPrescriptionDto(visit.id, prescription),
    createdAt: record?.createdAt,
    updatedAt: record?.updatedAt,
  };
}

/** Dùng cho danh sách bệnh án theo bệnh nhân (không có lượt khám đầy đủ). */
export function toMedicalRecordListDto(record: MedicalRecord): MedicalRecordResponseDto {
  return toMedicalRecordDto(
    { id: record.visitId, patientId: record.patientId, status: '', currentDoctorId: record.doctorId },
    record,
    null,
  );
}
