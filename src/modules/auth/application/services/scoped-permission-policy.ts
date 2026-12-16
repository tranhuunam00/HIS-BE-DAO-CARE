import { ForbiddenException, HttpStatus } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { AUTH_ROLE_NAME, BranchScopeMode, PATIENT_ROLE_NAME } from '../../domain/constants/auth.constants';
import { ScopedPermissionOrmEntity } from '../../infrastructure/database/scoped-permission.entity';
import { UserBranchScopeOrmEntity } from '../../infrastructure/database/user-branch-scope.entity';
import { BRANCH_ACCESS_ERROR_CODE, BRANCH_ACCESS_MESSAGES } from './branch-access';

/** Toàn bộ cờ quyền nghiệp vụ theo chi nhánh (cột can_* của scoped_permissions). */
export const SCOPED_PERMISSION_FLAGS = [
  'canView', 'canRead', 'canApprove', 'canConsult', 'canCancelConsult',
  'canEdit', 'canDelete', 'canUpdateHis', 'canShare', 'canStats',
  'canCancelApprove', 'canDeleteSeries', 'canViewHistory',
  'canRegisterPatient', 'canUpdatePatient', 'canDeletePatient', 'canManageAppointment',
  'canCheckIn', 'canPerformExam', 'canOrderServices', 'canPrescribeMedicine',
  'canConcludeExam', 'canExecuteLaboratory', 'canApproveResult', 'canCollectPayment',
  'canRefundPayment', 'canViewFinancialReports', 'canViewClinicalReports', 'canManagePharmacyStock',
  'canDispenseMedicine', 'canManageSchedules', 'canManageHR', 'canConfigureCatalog',
  'canConfigureSystem',
] as const;

export type ScopedPermissionFlag = (typeof SCOPED_PERMISSION_FLAGS)[number];
export type ScopedPermissionFlags = Record<ScopedPermissionFlag, boolean>;

type FlagSource = Partial<Record<ScopedPermissionFlag, unknown>> | null | undefined;

export const BRANCH_PERMISSION_ERROR_CODE = 'BRANCH_PERMISSION_DENIED';
export const BRANCH_PERMISSION_MESSAGE = 'Bạn không có quyền thực hiện thao tác này tại chi nhánh đang chọn';

const pickFlags = (source: FlagSource): ScopedPermissionFlags => {
  const flags = {} as ScopedPermissionFlags;
  for (const flag of SCOPED_PERMISSION_FLAGS) flags[flag] = source?.[flag] === true;
  return flags;
};

/**
 * Quyền hiệu lực của một người tại một chi nhánh.
 * Dòng quyền riêng của user (nếu có) THAY THẾ dòng quyền của nhóm, nhờ đó quản trị viên
 * vừa cấp thêm vừa thu bớt được quyền cho từng người.
 */
export function resolveEffectiveFlags(roleRow: FlagSource, userRow: FlagSource): ScopedPermissionFlags {
  return pickFlags(userRow ?? roleRow);
}

/** Gộp các dòng quyền (của nhóm + của user) thành quyền hiệu lực theo từng chi nhánh. */
export function mergeScopedPermissionRows(
  rows: Array<Pick<ScopedPermissionOrmEntity, 'branchId' | 'userId' | 'roleId'> & FlagSource>,
): Map<string, ScopedPermissionFlags> {
  const byBranch = new Map<string, { role?: FlagSource; user?: FlagSource }>();
  for (const row of rows) {
    const entry = byBranch.get(row.branchId) ?? {};
    if (row.userId) entry.user = row;
    else entry.role = row;
    byBranch.set(row.branchId, entry);
  }
  const merged = new Map<string, ScopedPermissionFlags>();
  for (const [branchId, { role, user }] of byBranch) merged.set(branchId, resolveEffectiveFlags(role, user));
  return merged;
}

export async function loadEffectivePermissions(
  dataSource: DataSource,
  userId: string,
  roleId: string | null | undefined,
): Promise<Map<string, ScopedPermissionFlags>> {
  const where: Array<Record<string, string>> = [{ userId }];
  if (roleId) where.push({ roleId });
  const rows = await dataSource.getRepository(ScopedPermissionOrmEntity).find({ where });
  return mergeScopedPermissionRows(rows);
}

export interface BranchPermissionUser {
  sub?: string;
  roleId?: string | null;
  roleName?: string | null;
  branchScopeMode?: string;
}

/** Tài khoản không bị kiểm bảng quyền chi nhánh: quản trị (toàn quyền) và bệnh nhân (kiểm ở PatientAccessService). */
export const isBranchPermissionExempt = (user: BranchPermissionUser | undefined): boolean =>
  !user?.sub || user.roleName === AUTH_ROLE_NAME.ADMIN || user.roleName === PATIENT_ROLE_NAME;

const forbidden = (code: string, message: string) =>
  new ForbiddenException({ statusCode: HttpStatus.FORBIDDEN, error: 'Forbidden', code, message });

async function allowedBranchIds(dataSource: DataSource, user: BranchPermissionUser): Promise<string[] | undefined> {
  if (user.branchScopeMode === BranchScopeMode.ALL) return undefined;
  const scopes = await dataSource
    .getRepository(UserBranchScopeOrmEntity)
    .find({ where: { userId: user.sub } });
  return scopes.map((scope) => scope.branchId);
}

/**
 * Chặn thao tác khi tài khoản không có ít nhất một cờ trong `anyOf` tại chi nhánh `branchId`.
 * Không xác định được chi nhánh (dữ liệu không gắn chi nhánh, ví dụ hồ sơ bệnh nhân):
 * chấp nhận nếu tài khoản có cờ đó ở bất kỳ chi nhánh nào trong phạm vi của mình.
 */
export async function assertBranchPermission(
  dataSource: DataSource,
  user: BranchPermissionUser | undefined,
  branchId: string | undefined,
  anyOf: readonly ScopedPermissionFlag[],
): Promise<void> {
  if (isBranchPermissionExempt(user) || anyOf.length === 0) return;
  const scope = await allowedBranchIds(dataSource, user!);
  if (branchId && scope && !scope.includes(branchId)) {
    throw forbidden(BRANCH_ACCESS_ERROR_CODE, BRANCH_ACCESS_MESSAGES.FORBIDDEN_BRANCH);
  }

  const permissions = await loadEffectivePermissions(dataSource, user!.sub!, user!.roleId);
  const grants = (flags: ScopedPermissionFlags | undefined) => !!flags && anyOf.some((flag) => flags[flag]);

  const allowed = branchId
    ? grants(permissions.get(branchId))
    : [...permissions.entries()].some(([id, flags]) => (!scope || scope.includes(id)) && grants(flags));
  if (!allowed) throw forbidden(BRANCH_PERMISSION_ERROR_CODE, BRANCH_PERMISSION_MESSAGE);
}

