import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { BranchScopeMode } from '../../domain/constants/auth.constants';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { loadEffectivePermissions } from '../services/scoped-permission-policy';
import { mapManagedUserResponse } from './user-admin.mapper';

@Injectable()
export class GetCurrentUserUseCase {
  constructor(private readonly dataSource: DataSource) {}

  async execute(userId: string) {
    const user = await this.dataSource.getRepository(UserOrmEntity).findOne({
      where: { id: userId },
      relations: {
        role: true,
        defaultBranch: true,
        loginTimeWindow: true,
        branchScopes: { branch: true },
      },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy user');
    }

    const staff = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId });
    const allowedBranches = user.branchScopeMode === BranchScopeMode.ALL
      ? await this.dataSource.getRepository(BranchOrmEntity).find({
          where: { isActive: true },
          order: { name: 'ASC' },
        })
      : (user.branchScopes ?? [])
          .map((scope) => scope.branch)
          .filter((branch): branch is BranchOrmEntity => Boolean(branch?.isActive));

    // Quyền theo chi nhánh: dòng riêng của user thay thế dòng của nhóm; chỉ trả các chi nhánh trong phạm vi tài khoản
    const allowedIds = new Set(allowedBranches.map((branch) => branch.id));
    const effective = await loadEffectivePermissions(this.dataSource, userId, user.roleId);
    const scopedPermissions = [...effective.entries()]
      .filter(([branchId]) => allowedIds.has(branchId))
      .map(([branchId, flags]) => ({ branchId, ...flags }));

    return {
      ...mapManagedUserResponse(user, staff),
      staff: staff ? {
        id: staff.id,
        fullName: staff.fullName,
        title: staff.title,
        email: staff.email,
        staffCode: staff.staffCode,
        identityNumber: staff.identityNumber,
      } : null,
      allowedBranches: allowedBranches.map((branch) => ({
        id: branch.id,
        name: branch.name,
        code: branch.code,
      })),
      scopedPermissions,
    };
  }
}
