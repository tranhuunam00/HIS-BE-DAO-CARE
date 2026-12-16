import { SetMetadata } from '@nestjs/common';
import type { ScopedPermissionFlag } from '../../../application/services/scoped-permission-policy';

export const REQUIRE_BRANCH_PERMISSION_KEY = 'branchPermission';

/** Cách tìm chi nhánh của thao tác để đối chiếu bảng quyền theo chi nhánh. */
export enum BranchPermissionSource {
  /** body.branchId */
  BODY_BRANCH = 'BODY_BRANCH',
  /** Lượt khám theo tham số đường dẫn (mặc định :id) */
  VISIT_PARAM = 'VISIT_PARAM',
  /** Đơn dịch vụ theo tham số đường dẫn (mặc định :id) → lượt khám */
  ORDER_PARAM = 'ORDER_PARAM',
  /** Đơn dịch vụ theo body.orderId → lượt khám */
  ORDER_BODY = 'ORDER_BODY',
  /** Lịch hẹn theo tham số đường dẫn (mặc định :id) */
  APPOINTMENT_PARAM = 'APPOINTMENT_PARAM',
  /** Dữ liệu không gắn chi nhánh (hồ sơ bệnh nhân): dùng chi nhánh đang chọn ở header X-Branch-Id */
  ACTIVE_BRANCH = 'ACTIVE_BRANCH',
}

export const ACTIVE_BRANCH_HEADER = 'x-branch-id';

export interface BranchPermissionRequirement {
  /** Chỉ cần có một trong các cờ này tại chi nhánh của thao tác */
  anyOf: ScopedPermissionFlag[];
  source: BranchPermissionSource;
  /** Tên tham số đường dẫn chứa id (mặc định 'id') */
  param?: string;
}

/**
 * Bắt buộc quyền theo chi nhánh (bảng quyền ma trận) cho thao tác nghiệp vụ.
 * Được kiểm trong PermissionsGuard, sau quyền theo vai trò. ADMIN và bệnh nhân được miễn.
 */
export const RequireBranchPermission = (requirement: BranchPermissionRequirement) =>
  SetMetadata(REQUIRE_BRANCH_PERMISSION_KEY, requirement);
