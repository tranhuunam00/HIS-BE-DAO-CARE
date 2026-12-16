import { ForbiddenException, HttpStatus } from '@nestjs/common';
import type { DataSource } from 'typeorm';
import { AUTH_ROLE_NAME, BranchScopeMode } from '../../domain/constants/auth.constants';
import { UserBranchScopeOrmEntity } from '../../infrastructure/database/user-branch-scope.entity';

export const BRANCH_ACCESS_MESSAGES = {
  FORBIDDEN_BRANCH: 'Bạn không có quyền xem dữ liệu của chi nhánh này',
} as const;

/** Mã lỗi để giao diện nhận diện chính xác (không dò theo câu chữ). */
export const BRANCH_ACCESS_ERROR_CODE = 'BRANCH_OUT_OF_SCOPE';

export interface BranchScopedUser {
  sub?: string;
  branchScopeMode?: string;
  roleName?: string | null;
}

/**
 * Chi nhánh được lọc cho một truy vấn danh sách:
 * - undefined: không giới hạn (ADMIN hoặc tài khoản phạm vi ALL, không chọn chi nhánh)
 * - mảng: chỉ các chi nhánh này (mảng rỗng => không có dữ liệu)
 * Chọn chi nhánh ngoài phạm vi => 403.
 */
export async function resolveBranchFilter(
  dataSource: DataSource,
  user: BranchScopedUser | undefined,
  requestedBranchId?: string,
): Promise<string[] | undefined> {
  if (user?.roleName === AUTH_ROLE_NAME.ADMIN || user?.branchScopeMode === BranchScopeMode.ALL) {
    return requestedBranchId ? [requestedBranchId] : undefined;
  }
  const scopes = user?.sub
    ? await dataSource.getRepository(UserBranchScopeOrmEntity).find({ where: { userId: user.sub } })
    : [];
  const allowed = scopes.map((scope) => scope.branchId);
  if (requestedBranchId) {
    if (!allowed.includes(requestedBranchId)) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        error: 'Forbidden',
        code: BRANCH_ACCESS_ERROR_CODE,
        message: BRANCH_ACCESS_MESSAGES.FORBIDDEN_BRANCH,
      });
    }
    return [requestedBranchId];
  }
  return allowed;
}
