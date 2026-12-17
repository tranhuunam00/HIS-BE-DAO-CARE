import { EntityManager } from 'typeorm';
import { PATIENT_ROLE_NAME } from '../../domain/constants/auth.constants';
import { RoleOrmEntity } from '../../infrastructure/database/role.entity';

/**
 * Tài khoản nhân viên (admin, điều phối, bác sĩ, ...) = mọi vai trò khác PATIENT.
 * Nhân viên chỉ đăng nhập bằng tên đăng nhập; email (đăng nhập, Google, quên mật khẩu) chỉ dành cho người bệnh.
 */
export async function isStaffAccount(manager: EntityManager, roleId: string | null | undefined): Promise<boolean> {
  if (!roleId) return false;
  const role = await manager.getRepository(RoleOrmEntity).findOneBy({ id: roleId });
  return !!role && role.name !== PATIENT_ROLE_NAME;
}

/** Chuỗi đăng nhập là email (có "@") chứ không phải tên đăng nhập / số điện thoại. */
export const isEmailIdentity = (identity: string): boolean => identity.includes('@');
