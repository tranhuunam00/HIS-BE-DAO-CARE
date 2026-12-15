import { syncStaffUserBranchScopes } from '../staff-user.helper';
import { StaffOrmEntity } from '../../../infrastructure/database/staff.entity';
import { StaffAssignmentOrmEntity } from '../../../infrastructure/database/staff-assignment.entity';
import { UserOrmEntity } from '../../../../auth/infrastructure/database/user.entity';
import { BranchScopeMode } from '../../../../auth/domain/constants/auth.constants';

function makeDataSource(opts: {
  staff: { id: string; userId: string | null } | null;
  user: { id: string; branchScopeMode: string; defaultBranchId: string | null } | null;
  assignments: Array<{ branchId: string; isPrimary: boolean }>;
}) {
  const inserted: any[] = [];
  const userUpdate = jest.fn();
  const qb: any = {
    insert: () => qb,
    into: () => qb,
    values: (v: any[]) => { inserted.push(...v); return qb; },
    orIgnore: () => qb,
    execute: jest.fn(async () => undefined),
  };
  const dataSource: any = {
    getRepository: (entity: unknown) => {
      if (entity === StaffOrmEntity) return { findOneBy: async () => opts.staff };
      if (entity === UserOrmEntity) return { findOneBy: async () => opts.user, update: userUpdate };
      if (entity === StaffAssignmentOrmEntity) return { find: async () => opts.assignments };
      throw new Error('unexpected repository');
    },
    createQueryBuilder: () => qb,
  };
  return { dataSource, inserted, userUpdate };
}

describe('syncStaffUserBranchScopes', () => {
  it('grants the assigned branches and sets the primary one as default', async () => {
    const { dataSource, inserted, userUpdate } = makeDataSource({
      staff: { id: 's1', userId: 'u1' },
      user: { id: 'u1', branchScopeMode: BranchScopeMode.SPECIFIC, defaultBranchId: null },
      assignments: [
        { branchId: 'b-long-bien', isPrimary: true },
        { branchId: 'b-long-bien', isPrimary: false },
        { branchId: 'b-cau-giay', isPrimary: false },
      ],
    });

    await syncStaffUserBranchScopes(dataSource, 's1');

    expect(inserted).toEqual([
      { userId: 'u1', branchId: 'b-long-bien' },
      { userId: 'u1', branchId: 'b-cau-giay' },
    ]);
    expect(userUpdate).toHaveBeenCalledWith('u1', { defaultBranchId: 'b-long-bien' });
  });

  it('leaves ALL-scope accounts and staff without an account untouched', async () => {
    const all = makeDataSource({
      staff: { id: 's1', userId: 'u1' },
      user: { id: 'u1', branchScopeMode: BranchScopeMode.ALL, defaultBranchId: null },
      assignments: [{ branchId: 'b1', isPrimary: true }],
    });
    await syncStaffUserBranchScopes(all.dataSource, 's1');
    expect(all.inserted).toEqual([]);
    expect(all.userUpdate).not.toHaveBeenCalled();

    const noAccount = makeDataSource({ staff: { id: 's2', userId: null }, user: null, assignments: [] });
    await syncStaffUserBranchScopes(noAccount.dataSource, 's2');
    expect(noAccount.inserted).toEqual([]);
  });

  it('keeps an existing default branch', async () => {
    const { dataSource, userUpdate } = makeDataSource({
      staff: { id: 's1', userId: 'u1' },
      user: { id: 'u1', branchScopeMode: BranchScopeMode.SPECIFIC, defaultBranchId: 'b-old' },
      assignments: [{ branchId: 'b-new', isPrimary: true }],
    });
    await syncStaffUserBranchScopes(dataSource, 's1');
    expect(userUpdate).not.toHaveBeenCalled();
  });
});
