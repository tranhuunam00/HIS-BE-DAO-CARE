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
  /** Có khi thuốc không trùng tên mà cùng nhóm với tác nhân dị ứng (vd dị ứng Penicillin, kê Amoxicillin). */
  drugClass?: string;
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
 * Nhóm thuốc hay gặp dị ứng chéo: bệnh nhân ghi dị ứng theo nhóm (vd "Penicillin") thì mọi thuốc
 * cùng nhóm (Amoxicillin, Ampicillin…) cũng phải cảnh báo, dù tên không chứa tên nhóm.
 * `aliases`: cách ghi tên nhóm (đã bỏ dấu, chữ thường); `members`: tiền tố/từ khóa hoạt chất trong nhóm.
 */
export const DRUG_ALLERGY_CLASSES: Array<{ name: string; aliases: string[]; members: string[] }> = [
  {
    name: 'Penicillin',
    aliases: ['penicil', 'beta lactam', 'betalactam', 'beta-lactam'],
    members: ['penicil', 'amoxicil', 'ampicil', 'cloxacil', 'oxacil', 'dicloxacil', 'flucloxacil', 'piperacil', 'ticarcil', 'sultamicil'],
  },
  {
    name: 'Cephalosporin',
    aliases: ['cephalospor', 'cefalospor', 'beta lactam', 'betalactam', 'beta-lactam'],
    members: ['cef', 'ceph'],
  },
  {
    name: 'Sulfonamide',
    aliases: ['sulfa', 'sulfonamid', 'sulphonamid'],
    members: ['sulfamethoxazol', 'sulfadiazin', 'sulfasalazin', 'cotrimoxazol', 'co-trimoxazol', 'sulfaguanidin'],
  },
  {
    name: 'Quinolone',
    aliases: ['quinolon'],
    members: ['floxacin', 'nalidixic'],
  },
  {
    name: 'Macrolide',
    aliases: ['macrolid'],
    members: ['azithromycin', 'clarithromycin', 'erythromycin', 'roxithromycin', 'spiramycin'],
  },
  {
    name: 'Tetracycline',
    aliases: ['tetracyclin', 'tetraxyclin'],
    members: ['tetracyclin', 'doxycyclin', 'minocyclin'],
  },
  {
    name: 'NSAID',
    aliases: ['nsaid', 'khang viem khong steroid', 'chong viem khong steroid', 'cvks'],
    members: ['ibuprofen', 'diclofenac', 'meloxicam', 'naproxen', 'piroxicam', 'ketoprofen', 'celecoxib', 'etoricoxib', 'indomethacin', 'aspirin', 'acetylsalicylic'],
  },
  {
    name: 'Aspirin',
    aliases: ['aspirin', 'acetylsalicylic'],
    members: ['aspirin', 'acetylsalicylic'],
  },
];

/** Nhóm thuốc mà tác nhân dị ứng (đã chuẩn hóa) thuộc về. */
function allergyClassesOf(allergen: string) {
  return DRUG_ALLERGY_CLASSES.filter((c) => c.aliases.some((a) => allergen.includes(a)));
}

/** Thuốc (tên hoặc hoạt chất đã chuẩn hóa) thuộc nhóm: một từ bắt đầu bằng / chứa từ khóa hoạt chất. */
function inClass(drugClass: { members: string[] }, candidate: string): boolean {
  if (!candidate) return false;
  const words = candidate.split(/[\s,()+/]+/);
  return drugClass.members.some((m) => (m.length <= 4 ? words.some((w) => w.startsWith(m)) : candidate.includes(m)));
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
    .map((a) => {
      const normalized = normalizeForMatch(a.allergen);
      return { ...a, normalized, classes: allergyClassesOf(normalized) };
    })
    .filter((a) => a.normalized.length > 0);

  const conflicts: AllergyConflict[] = [];
  items.forEach((item, itemIndex) => {
    if (item.allergyOverrideReason && item.allergyOverrideReason.trim()) return;
    const name = normalizeForMatch(item.medicationName);
    const ingredient = normalizeForMatch(item.activeIngredient);
    for (const allergy of drugAllergies) {
      const direct = matches(allergy.normalized, name) || matches(allergy.normalized, ingredient);
      const sameClass = direct ? undefined : allergy.classes.find((c) => inClass(c, name) || inClass(c, ingredient));
      if (direct || sameClass) {
        conflicts.push({
          itemIndex,
          medicationName: item.medicationName,
          allergyId: allergy.id,
          allergen: allergy.allergen,
          severity: allergy.severity,
          ...(sameClass ? { drugClass: sameClass.name } : {}),
        });
      }
    }
  });
  return conflicts;
}
