import { Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { BranchScopeMode } from '../../domain/constants/auth.constants';
import { UserOrmEntity } from '../../infrastructure/database/user.entity';
import { ManagedUserResponseDto, UpdateManagedUserDto } from '../dtos/user-admin.dto';
import {
  ensureEmailAvailable,
  ensureRoleExists,
  ensureStaffCanUseAccount,
  ensureUsernameAvailable,
  normalizeBranchScope,
  replaceUserBranchScopes,
  ensureIdentityNumberAvailable,
} from './managed-user-policy';
import { mapManagedUserResponse } from './user-admin.mapper';

@Injectable()
export class UpdateManagedUserUseCase {
  constructor(private readonly dataSource: DataSource) {}

  async execute(id: string, dto: UpdateManagedUserDto): Promise<ManagedUserResponseDto> {
    const userRepository = this.dataSource.getRepository(UserOrmEntity);
    const user = await userRepository.findOne({
      where: { id },
      relations: { branchScopes: true },
    });
    if (!user) {
      throw new NotFoundException('Không tìm thấy user');
    }

    const currentStaff = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId: id });
    let staff = currentStaff;
    if (dto.staffId && dto.staffId !== currentStaff?.id) {
      staff = await ensureStaffCanUseAccount(this.dataSource, dto.staffId, id);
      if (currentStaff) {
        await this.dataSource.getRepository(StaffOrmEntity).update(currentStaff.id, { userId: null });
      }
      await this.dataSource.getRepository(StaffOrmEntity).update(staff.id, { userId: id });
    }

    if (dto.identityNumber) {
      if (!staff) {
        throw new NotFoundException('Không tìm thấy nhân viên liên kết với tài khoản này');
      }
      await ensureIdentityNumberAvailable(this.dataSource, dto.identityNumber, staff.id);
      await this.dataSource.getRepository(StaffOrmEntity).update(staff.id, { identityNumber: dto.identityNumber });
      staff.identityNumber = dto.identityNumber;
    }

    if (dto.roleId) {
      await ensureRoleExists(this.dataSource, dto.roleId);
      user.roleId = dto.roleId;
    }

    if (dto.username && dto.username !== user.username) {
      await ensureUsernameAvailable(this.dataSource, dto.username, id);
      user.username = dto.username;
    }

    if (dto.email && dto.email !== user.email) {
      await ensureEmailAvailable(this.dataSource, dto.email, id);
      user.email = dto.email;
    }

    let nextScopeBranchIds: string[] | null = null;
    const nextDefaultBranchId = dto.defaultBranchId ?? user.defaultBranchId;
    if (nextDefaultBranchId) {
      const nextScopeMode = dto.branchScopeMode ?? user.branchScopeMode ?? BranchScopeMode.SPECIFIC;
      const nextBranchIds = dto.branchIds ?? user.branchScopes?.map((scope) => scope.branchId) ?? [];
      const scope = await normalizeBranchScope(this.dataSource, nextDefaultBranchId, nextScopeMode, nextBranchIds);
      user.defaultBranchId = nextDefaultBranchId;
      user.branchScopeMode = scope.branchScopeMode;
      nextScopeBranchIds = scope.branchIds;
    }

    if (typeof dto.bypassIpRestriction === 'boolean') {
      user.bypassIpRestriction = dto.bypassIpRestriction;
    }

    if (Object.prototype.hasOwnProperty.call(dto, 'loginTimeWindowId')) {
      user.loginTimeWindowId = dto.loginTimeWindowId ?? null;
    }

    if (Object.prototype.hasOwnProperty.call(dto, 'failedLoginLimit')) {
      user.failedLoginLimit = dto.failedLoginLimit ?? null;
    }

    // Không để quan hệ branchScopes (nạp lúc đầu, đã cũ) ghi đè phạm vi mới: lưu user trước, ghi phạm vi sau
    delete (user as Partial<UserOrmEntity>).branchScopes;
    await userRepository.save(user);
    if (nextScopeBranchIds) {
      await replaceUserBranchScopes(this.dataSource, id, nextScopeBranchIds);
    }

    const hydrated = await userRepository.findOneOrFail({
      where: { id },
      relations: {
        role: true,
        defaultBranch: true,
        loginTimeWindow: true,
        branchScopes: { branch: true },
      },
    });
    const latestStaff = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ userId: id });
    return mapManagedUserResponse(hydrated, latestStaff ?? staff ?? null);
  }
}
