import { ForbiddenException } from '@nestjs/common';
import { ScopedPermissionOrmEntity } from '../../../infrastructure/database/scoped-permission.entity';
import { UserBranchScopeOrmEntity } from '../../../infrastructure/database/user-branch-scope.entity';
import {
  BRANCH_PERMISSION_ERROR_CODE,
  assertBranchPermission,
  mergeScopedPermissionRows,
  resolveEffectiveFlags,
} from '../scoped-permission-policy';
import { BRANCH_ACCESS_ERROR_CODE } from '../branch-access';

const BRANCH_A = 'branch-a';
const BRANCH_B = 'branch-b';
const ROLE_ID = 'role-reception';
const USER_ID = 'user-1';

function buildDataSource(rows: any[], scopeBranchIds: string[]) {
  return {
    getRepository: jest.fn((entity: unknown) => {
      if (entity === ScopedPermissionOrmEntity) {
        return {
          find: jest.fn(async ({ where }: any) =>
            rows.filter((row) => where.some((w: any) => (w.userId && row.userId === w.userId) || (w.roleId && row.roleId === w.roleId))),
          ),
        };
      }
      if (entity === UserBranchScopeOrmEntity) {
        return { find: jest.fn(async () => scopeBranchIds.map((branchId) => ({ userId: USER_ID, branchId }))) };
      }
      throw new Error('unexpected repository');
    }),
  } as any;
}

const staff = { sub: USER_ID, roleId: ROLE_ID, roleName: 'RECEPTION', branchScopeMode: 'SPECIFIC' };

async function expectForbiddenCode(promise: Promise<unknown>, code: string) {
  await expect(promise).rejects.toBeInstanceOf(ForbiddenException);
  await promise.catch((err: ForbiddenException) => expect((err.getResponse() as any).code).toBe(code));
}

describe('scoped permission policy', () => {
  it('lets a user row replace the role row so flags can be revoked per user', () => {
    const flags = resolveEffectiveFlags({ canCheckIn: true, canCollectPayment: true }, { canCheckIn: true, canCollectPayment: false });
    expect(flags.canCheckIn).toBe(true);
    expect(flags.canCollectPayment).toBe(false);
  });

  it('falls back to the role row when the user has no row for the branch', () => {
    const merged = mergeScopedPermissionRows([
      { branchId: BRANCH_A, roleId: ROLE_ID, userId: null, canCheckIn: true } as any,
      { branchId: BRANCH_B, roleId: null, userId: USER_ID, canPerformExam: true } as any,
    ]);
    expect(merged.get(BRANCH_A)?.canCheckIn).toBe(true);
    expect(merged.get(BRANCH_B)?.canPerformExam).toBe(true);
    expect(merged.get(BRANCH_B)?.canCheckIn).toBe(false);
  });

  it('allows a staff action when one of the flags is granted at the branch', async () => {
    const ds = buildDataSource([{ branchId: BRANCH_A, roleId: ROLE_ID, userId: null, canCheckIn: true }], [BRANCH_A]);
    await expect(assertBranchPermission(ds, staff, BRANCH_A, ['canPerformExam', 'canCheckIn'])).resolves.toBeUndefined();
  });

  it('denies a staff action without the flag at that branch', async () => {
    const ds = buildDataSource([{ branchId: BRANCH_A, roleId: ROLE_ID, userId: null, canCheckIn: true }], [BRANCH_A]);
    await expectForbiddenCode(assertBranchPermission(ds, staff, BRANCH_A, ['canCollectPayment']), BRANCH_PERMISSION_ERROR_CODE);
  });

  it('denies a branch outside the account scope even if the matrix grants it', async () => {
    const ds = buildDataSource([{ branchId: BRANCH_B, roleId: ROLE_ID, userId: null, canCheckIn: true }], [BRANCH_A]);
    await expectForbiddenCode(assertBranchPermission(ds, staff, BRANCH_B, ['canCheckIn']), BRANCH_ACCESS_ERROR_CODE);
  });

  it('accepts unbranched data when the flag exists in any branch inside the scope only', async () => {
    const rows = [{ branchId: BRANCH_B, roleId: ROLE_ID, userId: null, canRegisterPatient: true }];
    await expectForbiddenCode(
      assertBranchPermission(buildDataSource(rows, [BRANCH_A]), staff, undefined, ['canRegisterPatient']),
      BRANCH_PERMISSION_ERROR_CODE,
    );
    await expect(
      assertBranchPermission(buildDataSource(rows, [BRANCH_A, BRANCH_B]), staff, undefined, ['canRegisterPatient']),
    ).resolves.toBeUndefined();
  });

  it('exempts ADMIN, patients and anonymous callers', async () => {
    const ds = buildDataSource([], []);
    await expect(assertBranchPermission(ds, { ...staff, roleName: 'ADMIN' }, BRANCH_A, ['canCheckIn'])).resolves.toBeUndefined();
    await expect(assertBranchPermission(ds, { ...staff, roleName: 'PATIENT' }, BRANCH_A, ['canCheckIn'])).resolves.toBeUndefined();
    await expect(assertBranchPermission(ds, undefined, BRANCH_A, ['canCheckIn'])).resolves.toBeUndefined();
    expect(ds.getRepository).not.toHaveBeenCalled();
  });
});
