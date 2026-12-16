import { CanActivate, ExecutionContext, Injectable, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { RoleOrmEntity } from '../../../infrastructure/database/role.entity';
import { REQUIRE_PERMISSIONS_KEY } from '../decorators/require-permissions.decorator';
import { AUTH_ROLE_NAME } from '../../../domain/constants/auth.constants';
import {
  REQUIRE_BRANCH_PERMISSION_KEY,
  type BranchPermissionRequirement,
} from '../decorators/require-branch-permission.decorator';
import { assertBranchPermission, isBranchPermissionExempt } from '../../../application/services/scoped-permission-policy';
import { resolveRequestBranch } from './branch-permission.resolver';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly dataSource: DataSource
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredPermissions = this.reflector.getAllAndOverride<string[]>(
      REQUIRE_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()]
    );

    const request = context.switchToHttp().getRequest();
    if (!requiredPermissions || requiredPermissions.length === 0) {
      await this.checkBranchPermission(context, request);
      return true;
    }

    const userPayload = (request as any).user;
    if (!userPayload || !userPayload.roleId) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    // Load role và permissions của người dùng từ Database
    const roleRepository = this.dataSource.getRepository(RoleOrmEntity);
    const role = await roleRepository.findOne({
      where: { id: userPayload.roleId },
      relations: { permissions: true },
    });
    if (!role) {
      throw new ForbiddenException('Không tìm thấy vai trò của người dùng');
    }

    // Quản trị viên có toàn quyền (kể cả các quyền mới chưa được seed/migrate vào DB)
    if (role.name === AUTH_ROLE_NAME.ADMIN) {
      return true;
    }

    const userPermissions = role.permissions.map((p: any) => p.name);
    const hasPermission = requiredPermissions.every((perm) =>
      userPermissions.includes(perm)
    );

    if (!hasPermission) {
      throw new ForbiddenException('Bạn không có quyền thực hiện hành động này');
    }

    await this.checkBranchPermission(context, request);
    return true;
  }

  /** Quyền theo chi nhánh (bảng quyền ma trận) cho các thao tác gắn @RequireBranchPermission. */
  private async checkBranchPermission(context: ExecutionContext, request: any): Promise<void> {
    const requirement = this.reflector.getAllAndOverride<BranchPermissionRequirement | undefined>(
      REQUIRE_BRANCH_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!requirement || isBranchPermissionExempt(request.user)) return;

    const branchId = await resolveRequestBranch(this.dataSource, request, requirement);
    // Không tìm thấy lượt khám/đơn/lịch hẹn: để use case trả 404/400 đúng nghĩa
    if (branchId === null) return;
    await assertBranchPermission(this.dataSource, request.user, branchId, requirement.anyOf);
  }
}
