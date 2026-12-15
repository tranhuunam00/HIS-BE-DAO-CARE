import { ConflictException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { UserOrmEntity } from '../../../auth/infrastructure/database/user.entity';
import { RoleOrmEntity } from '../../../auth/infrastructure/database/role.entity';
import { PASSWORD_HASH_ROUNDS, BranchScopeMode } from '../../../auth/domain/constants/auth.constants';
import { UserBranchScopeOrmEntity } from '../../../auth/infrastructure/database/user-branch-scope.entity';
import { StaffOrmEntity } from '../../infrastructure/database/staff.entity';
import { StaffAssignmentOrmEntity } from '../../infrastructure/database/staff-assignment.entity';

export async function ensureStaffUser(
  dataSource: DataSource,
  email: string | null,
  phone: string,
  username?: string,
  password?: string,
  roleId?: string,
  currentUserId?: string | null
): Promise<string | null> {
  if (!username && !password && !roleId) {
    return currentUserId || null;
  }

  const userRepository = dataSource.getRepository(UserOrmEntity);
  const roleRepository = dataSource.getRepository(RoleOrmEntity);

  const trimmedUsername = username?.trim();
  const trimmedEmail = email?.trim().toLowerCase();

  // Validate uniqueness
  if (trimmedUsername) {
    const existing = await userRepository.findOneBy({ username: trimmedUsername });
    if (existing && existing.id !== currentUserId) {
      throw new ConflictException('Tên đăng nhập (Username) này đã được sử dụng bởi tài khoản khác');
    }
  }

  if (trimmedEmail) {
    const existing = await userRepository.findOneBy({ email: trimmedEmail });
    if (existing && existing.id !== currentUserId) {
      throw new ConflictException('Email này đã được sử dụng bởi tài khoản khác');
    }
  }

  const passwordHash = password ? await bcrypt.hash(password, PASSWORD_HASH_ROUNDS) : undefined;

  let user: UserOrmEntity | null = null;
  if (currentUserId) {
    user = await userRepository.findOneBy({ id: currentUserId });
  }

  if (user) {
    if (trimmedUsername) user.username = trimmedUsername;
    if (trimmedEmail) user.email = trimmedEmail;
    if (passwordHash) user.passwordHash = passwordHash;
    if (roleId) user.roleId = roleId;
    const saved = await userRepository.save(user);
    return saved.id;
  } else {
    // Determine default role if not provided
    let finalRoleId = roleId;
    if (!finalRoleId) {
      const defaultRole = await roleRepository.findOneBy({ name: 'DOCTOR' });
      if (!defaultRole) {
        throw new NotFoundException('Không tìm thấy vai trò mặc định (DOCTOR)');
      }
      finalRoleId = defaultRole.id;
    }

    const newUser = userRepository.create({
      id: randomUUID(),
      email: trimmedEmail || `${phone}@hisdaocare.com`,
      username: trimmedUsername || phone,
      passwordHash: passwordHash || (await bcrypt.hash('123456', PASSWORD_HASH_ROUNDS)),
      roleId: finalRoleId,
      isActive: true,
      // Chỉ được vào các chi nhánh mà nhân sự được phân công (đồng bộ qua syncStaffUserBranchScopes)
      branchScopeMode: BranchScopeMode.SPECIFIC,
      bypassIpRestriction: true,
    });

    const saved = await userRepository.save(newUser);
    return saved.id;
  }
}

/**
 * Đồng bộ phạm vi chi nhánh của tài khoản nhân sự theo nơi làm việc được phân công:
 * thêm các chi nhánh còn thiếu (không gỡ chi nhánh admin đã cấp thêm) và đặt chi nhánh mặc định
 * là cơ sở chính nếu tài khoản chưa có. Tài khoản phạm vi ALL giữ nguyên.
 */
export async function syncStaffUserBranchScopes(dataSource: DataSource, staffId: string): Promise<void> {
  const staff = await dataSource.getRepository(StaffOrmEntity).findOneBy({ id: staffId });
  if (!staff?.userId) return;

  const userRepository = dataSource.getRepository(UserOrmEntity);
  const user = await userRepository.findOneBy({ id: staff.userId });
  if (!user || user.branchScopeMode !== BranchScopeMode.SPECIFIC) return;

  const assignments = await dataSource.getRepository(StaffAssignmentOrmEntity).find({ where: { staffId } });
  const branchIds = [...new Set(assignments.map((a) => a.branchId))];
  if (branchIds.length > 0) {
    await dataSource
      .createQueryBuilder()
      .insert()
      .into(UserBranchScopeOrmEntity)
      .values(branchIds.map((branchId) => ({ userId: user.id, branchId })))
      .orIgnore()
      .execute();
  }

  const primary = assignments.find((a) => a.isPrimary) ?? assignments[0];
  if (!user.defaultBranchId && primary) {
    await userRepository.update(user.id, { defaultBranchId: primary.branchId });
  }
}
