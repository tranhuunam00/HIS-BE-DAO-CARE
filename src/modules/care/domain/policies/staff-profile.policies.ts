import {
  ACADEMIC_TITLES,
  DEGREES,
  FOCUS_AREAS,
  LICENSE_TERM_FROM,
  LICENSE_VALID_YEARS,
  MAX_FOCUS_AREAS,
  SPECIALTY_GROUPS,
  SPECIALTY_LEVELS,
} from '../constants/staff-profile.constants';

/**
 * Hạn giấy phép: cấp từ 01/01/2024 có thời hạn 5 năm (Luật KBCB 2023);
 * chứng chỉ cấp trước đó không ghi thời hạn.
 */
export function licenseExpiry(issuedDate: string): string | null {
  if (issuedDate < LICENSE_TERM_FROM) return null;
  const d = new Date(`${issuedDate}T00:00:00Z`);
  d.setUTCFullYear(d.getUTCFullYear() + LICENSE_VALID_YEARS);
  return d.toISOString().slice(0, 10);
}

const inList = (list: readonly string[], v: string | null | undefined) =>
  v == null || v === '' || list.includes(v);

/** Kiểm tra mục 02 (null = hợp lệ, chuỗi = lý do lỗi). */
export function invalidAcademic(
  p: {
    academicTitle: string | null;
    degree: string | null;
    specialtyLevel: string | null;
    graduationYear: number | null;
  },
  nowYear: number,
): string | null {
  if (!inList(ACADEMIC_TITLES, p.academicTitle)) return 'academicTitle';
  if (!inList(DEGREES, p.degree)) return 'degree';
  if (!inList(SPECIALTY_LEVELS, p.specialtyLevel)) return 'specialtyLevel';
  if (
    p.graduationYear != null &&
    (p.graduationYear < 1950 || p.graduationYear > nowYear)
  )
    return 'graduationYear';
  return null;
}

/** Kiểm tra mục 04. */
export function invalidSpecialty(p: {
  specialtyGroup: string;
  focusAreas: string[];
}): string | null {
  if (!inList(SPECIALTY_GROUPS, p.specialtyGroup)) return 'specialtyGroup';
  if (p.focusAreas.length > MAX_FOCUS_AREAS) return 'focusLimit';
  if (p.focusAreas.some((f) => !(FOCUS_AREAS as readonly string[]).includes(f)))
    return 'focusAreas';
  return null;
}

/**
 * Danh xưng hiển thị: "ThS.BS.CKI" (học hàm · học vị · BS với bác sĩ · trình độ chuyên khoa),
 * ghép trước họ tên trên website, đơn thuốc, bệnh án.
 */
export function professionalPrefix(p: {
  academicTitle?: string | null;
  degree?: string | null;
  specialtyLevel?: string | null;
  isDoctor?: boolean;
}): string {
  const parts = [p.academicTitle, p.degree];
  if (p.isDoctor && p.degree !== 'BS') parts.push('BS');
  parts.push(p.specialtyLevel);
  return parts.filter(Boolean).join('.');
}

/** So sánh nông 2 payload (bỏ qua tệp đính kèm) để biết có thay đổi thật không. */
export function samePayload(
  a: Record<string, unknown> | null,
  b: Record<string, unknown>,
): boolean {
  if (!a) return false;
  return Object.keys(b)
    .filter((k) => !/documentUrl/i.test(k))
    .every(
      (k) => JSON.stringify(a[k] ?? null) === JSON.stringify(b[k] ?? null),
    );
}
