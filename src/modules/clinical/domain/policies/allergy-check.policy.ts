import { ALLERGEN_TYPE } from '../constants/clinical.constants';
import type { PatientAllergy, PrescriptionItem } from '../entities/clinical.models';

/** Độ dài tối thiểu của tác nhân dị ứng để so khớp chứa-trong (tránh khớp nhầm chuỗi quá ngắn). */
export const MIN_ALLERGEN_MATCH_LENGTH = 3;

export interface AllergyConflict {
  itemIndex: number;
  medicationName: string;
  allergyId: string;
  allergen: string;
  severity: string | null;
}

/** Chuẩn hóa để so khớp: thường hóa, bỏ dấu tiếng Việt, gộp khoảng trắng. */
export function normalizeForMatch(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function matches(allergen: string, candidate: string): boolean {
  if (!allergen || !candidate) return false;
  if (allergen === candidate) return true;
  if (allergen.length < MIN_ALLERGEN_MATCH_LENGTH) return false;
  return candidate.includes(allergen);
}

/**
 * Tìm dòng thuốc trùng dị ứng loại thuốc của bệnh nhân (theo tên thuốc hoặc hoạt chất).
 * Dòng đã có lý do vượt cảnh báo (allergyOverrideReason) không bị tính là xung đột.
 */
export function findAllergyConflicts(
  items: Array<Pick<PrescriptionItem, 'medicationName' | 'activeIngredient' | 'allergyOverrideReason'>>,
  allergies: Array<Pick<PatientAllergy, 'id' | 'allergen' | 'allergenType' | 'severity'>>,
): AllergyConflict[] {
  const drugAllergies = allergies
    .filter((a) => a.allergenType === ALLERGEN_TYPE.DRUG)
    .map((a) => ({ ...a, normalized: normalizeForMatch(a.allergen) }))
    .filter((a) => a.normalized.length > 0);

  const conflicts: AllergyConflict[] = [];
  items.forEach((item, itemIndex) => {
    if (item.allergyOverrideReason && item.allergyOverrideReason.trim()) return;
    const name = normalizeForMatch(item.medicationName);
    const ingredient = normalizeForMatch(item.activeIngredient);
    for (const allergy of drugAllergies) {
      if (matches(allergy.normalized, name) || matches(allergy.normalized, ingredient)) {
        conflicts.push({
          itemIndex,
          medicationName: item.medicationName,
          allergyId: allergy.id,
          allergen: allergy.allergen,
          severity: allergy.severity,
        });
      }
    }
  });
  return conflicts;
}
