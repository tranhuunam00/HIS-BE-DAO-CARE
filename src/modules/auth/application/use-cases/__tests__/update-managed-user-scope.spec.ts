import { UpdateManagedUserUseCase } from '../update-managed-user.use-case';
import { UserOrmEntity } from '../../../infrastructure/database/user.entity';
import { UserBranchScopeOrmEntity } from '../../../infrastructure/database/user-branch-scope.entity';
import { StaffOrmEntity } from '../../../../org/infrastructure/database/staff.entity';
import { BranchOrmEntity } from '../../../../org/infrastructure/database/branch.entity';
import { BranchScopeMode } from '../../../domain/constants/auth.constants';

/**
 * Hồi quy: user nạp kèm branchScopes cũ; nếu ghi phạm vi mới rồi mới save(user) thì TypeORM xóa các dòng mới
 * (quan hệ OneToMany cũ ghi đè). Phạm vi phải được ghi SAU khi lưu user.
 */
describe('UpdateManagedUserUseCase branch scope', () => {
  it('writes the new branch scopes after saving the user', async () => {
    const calls: string[] = [];
    const user: any = {
      id: 'u1',
      username: 'lb.bshuy',
      email: 'lb.bshuy@daocare.vn',
      roleId: 'r-doctor',
      defaultBranchId: null,
      branchScopeMode: BranchScopeMode.ALL,
      branchScopes: [],
    };
    const userRepository = {
      findOne: jest.fn(async () => user),
      save: jest.fn(async (u: any) => {
        calls.push(`save-user(branchScopes=${'branchScopes' in u ? 'present' : 'absent'})`);
        return u;
      }),
      findOneOrFail: jest.fn(async () => ({ ...user, branchScopes: [], role: { name: 'DOCTOR' } })),
    };
    const scopeRepository = {
      delete: jest.fn(async () => calls.push('delete-scopes')),
      create: jest.fn((v: any) => v),
      save: jest.fn(async (rows: any[]) => calls.push(`insert-scopes:${rows.map((r) => r.branchId).join(',')}`)),
    };
    const branch = { id: 'b-lb', name: 'E2E Long Biên', isActive: true };
    const dataSource: any = {
      getRepository: (entity: unknown) => {
        if (entity === UserOrmEntity) return userRepository;
        if (entity === UserBranchScopeOrmEntity) return scopeRepository;
        if (entity === StaffOrmEntity) return { findOneBy: async () => null };
        if (entity === BranchOrmEntity) return { findOneBy: async () => branch, find: async () => [branch] };
        throw new Error('unexpected repository');
      },
    };

    await new UpdateManagedUserUseCase(dataSource).execute('u1', {
      defaultBranchId: 'b-lb',
      branchScopeMode: BranchScopeMode.SPECIFIC,
      branchIds: ['b-lb'],
    } as any);

    expect(calls).toEqual(['save-user(branchScopes=absent)', 'delete-scopes', 'insert-scopes:b-lb']);
    expect(user.branchScopeMode).toBe(BranchScopeMode.SPECIFIC);
    expect(user.defaultBranchId).toBe('b-lb');
  });
});
