import { ForbiddenException } from '@nestjs/common';
import {
  HOUSEHOLD_RELATION,
  type HouseholdRelation,
} from '../../domain/constants/care.constants';
import type { ICareAccess } from '../../domain/repositories/care.repository.interface';

/** Người dùng do JwtAuthGuard gắn vào request. */
export interface CareUser {
  sub: string;
  roleName?: string | null;
}

export const STAFF_ONLY_MESSAGE =
  'Chức năng này chỉ dành cho nhân viên phòng khám';

export function assertStaff(
  access: ICareAccess,
  user: CareUser | undefined,
): void {
  if (!user || access.isPatient(user))
    throw new ForbiddenException(STAFF_ONLY_MESSAGE);
}

/** Nhãn quan hệ tiếng Việt (so với chủ hộ). */
export function relationLabel(
  relation: HouseholdRelation,
  gender?: string | null,
): string {
  const female = gender === 'FEMALE';
  switch (relation) {
    case HOUSEHOLD_RELATION.OWNER:
      return 'Chủ hộ';
    case HOUSEHOLD_RELATION.SPOUSE:
      return female ? 'Vợ' : 'Chồng';
    case HOUSEHOLD_RELATION.PARENT:
      return female ? 'Mẹ' : 'Bố';
    case HOUSEHOLD_RELATION.CHILD:
      return 'Con';
    case HOUSEHOLD_RELATION.GRANDPARENT:
      return female ? 'Bà' : 'Ông';
    case HOUSEHOLD_RELATION.GRANDCHILD:
      return 'Cháu';
    case HOUSEHOLD_RELATION.SIBLING:
      return 'Anh/chị/em';
    case HOUSEHOLD_RELATION.CHILD_IN_LAW:
      return female ? 'Con dâu' : 'Con rể';
    default:
      return 'Người thân';
  }
}

export function ageOf(
  dob: string | null | undefined,
  now: Date,
): number | null {
  if (!dob) return null;
  const d = new Date(dob);
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age;
}

export function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
