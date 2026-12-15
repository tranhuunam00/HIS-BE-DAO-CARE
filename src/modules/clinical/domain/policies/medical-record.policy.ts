import { VISIT_TERMINAL_STATUSES } from '../../../../common/constants/workflow.constants';
import { CLINICAL_MESSAGES, MEDICAL_RECORD_STATUS } from '../constants/clinical.constants';
import type { MedicalRecord, MedicalRecordDiagnosis, Prescription } from '../entities/clinical.models';

/** Lý do không được sửa bệnh án / đơn thuốc, hoặc null nếu được sửa. */
export function getEditBlockReason(visitStatus: string, recordStatus?: string | null): string | null {
  if (VISIT_TERMINAL_STATUSES.includes(visitStatus)) {
    return CLINICAL_MESSAGES.VISIT_CLOSED;
  }
  if (recordStatus === MEDICAL_RECORD_STATUS.FINALIZED) {
    return CLINICAL_MESSAGES.RECORD_FINALIZED;
  }
  return null;
}

/** Kiểm tra danh sách chẩn đoán; requirePrimary = true khi hoàn tất bệnh án. */
export function validateDiagnoses(
  diagnoses: Array<Pick<MedicalRecordDiagnosis, 'isPrimary'>>,
  requirePrimary: boolean,
): string | null {
  const primaryCount = diagnoses.filter((d) => d.isPrimary).length;
  if (primaryCount > 1) return CLINICAL_MESSAGES.MULTIPLE_PRIMARY_DIAGNOSES;
  if (requirePrimary && primaryCount === 0) return CLINICAL_MESSAGES.PRIMARY_DIAGNOSIS_REQUIRED;
  return null;
}

function formatDiagnosis(d: Pick<MedicalRecordDiagnosis, 'code' | 'name'>): string {
  return d.code ? `${d.code} - ${d.name}` : d.name;
}

/** Một dòng hướng dẫn dùng thuốc cho app bệnh nhân, vd "Sáng 1 viên, tối 1 viên · 7 ngày". */
function formatInstruction(item: Prescription['items'][number]): string {
  const parts = [item.dosage, item.days ? `${item.days} ngày` : null, item.note].filter(
    (p): p is string => !!p && p.trim().length > 0,
  );
  return parts.join(' · ');
}

export interface VisitClinicalSummary {
  diagnosis: string | null;
  advice: string | null;
  prescriptions: Array<{ name: string; instruction: string; quantity: string }>;
}

/**
 * Tóm tắt lâm sàng gắn vào lượt khám (GET /visits) – chỉ lấy từ bệnh án ĐÃ HOÀN TẤT
 * để bệnh nhân không thấy bản nháp. Chẩn đoán chính đứng đầu.
 */
/** Tên thuốc đã có hàm lượng khi chứa số + đơn vị (vd. "Amlodipine 5mg", "Augmentin 1g"). */
const STRENGTH_IN_NAME = /\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|g|ml|l|%|iu|ui|đv)(?![a-zà-ỹ])/i;

/** Ghép hàm lượng vào tên thuốc, trừ khi tên (thường lấy từ danh mục) đã ghi hàm lượng. */
export function formatMedicationName(name: string, concentration: string | null | undefined): string {
  if (!concentration || STRENGTH_IN_NAME.test(name)) return name;
  return `${name} ${concentration}`;
}

export function buildVisitClinicalSummary(
  record: Pick<MedicalRecord, 'status' | 'advice' | 'diagnoses'> | null | undefined,
  prescription: Pick<Prescription, 'items'> | null | undefined,
): VisitClinicalSummary {
  if (!record || record.status !== MEDICAL_RECORD_STATUS.FINALIZED) {
    return { diagnosis: null, advice: null, prescriptions: [] };
  }
  const ordered = [...(record.diagnoses ?? [])].sort(
    (a, b) => Number(b.isPrimary) - Number(a.isPrimary) || a.sortOrder - b.sortOrder,
  );
  const items = [...(prescription?.items ?? [])].sort((a, b) => a.sortOrder - b.sortOrder);
  return {
    diagnosis: ordered.length > 0 ? ordered.map(formatDiagnosis).join('; ') : null,
    advice: record.advice ?? null,
    prescriptions: items.map((item) => ({
      name: formatMedicationName(item.medicationName, item.concentration),
      instruction: formatInstruction(item),
      quantity: [Number(item.quantity), item.unit].filter((p) => p !== null && p !== '').join(' '),
    })),
  };
}
