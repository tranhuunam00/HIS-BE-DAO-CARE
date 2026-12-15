import { ForbiddenException } from '@nestjs/common';
import { resolveBranchFilter } from '../branch-access';

const dataSourceWith = (branchIds: string[]) =>
  ({ getRepository: () => ({ find: jest.fn(async () => branchIds.map((branchId) => ({ branchId }))) }) }) as any;

describe('resolveBranchFilter', () => {
  it('does not restrict ADMIN or ALL-scope accounts unless a branch is chosen', async () => {
    await expect(resolveBranchFilter(dataSourceWith([]), { sub: 'u', roleName: 'ADMIN', branchScopeMode: 'SPECIFIC' })).resolves.toBeUndefined();
    await expect(resolveBranchFilter(dataSourceWith([]), { sub: 'u', branchScopeMode: 'ALL' })).resolves.toBeUndefined();
    await expect(resolveBranchFilter(dataSourceWith([]), { sub: 'u', branchScopeMode: 'ALL' }, 'b-9')).resolves.toEqual(['b-9']);
  });

  it('limits SPECIFIC accounts to their own branches by default', async () => {
    await expect(resolveBranchFilter(dataSourceWith(['b-1', 'b-2']), { sub: 'u', branchScopeMode: 'SPECIFIC' })).resolves.toEqual(['b-1', 'b-2']);
    await expect(resolveBranchFilter(dataSourceWith([]), { sub: 'u', branchScopeMode: 'SPECIFIC' })).resolves.toEqual([]);
  });

  it('allows choosing an own branch and rejects another one', async () => {
    const ds = dataSourceWith(['b-1']);
    await expect(resolveBranchFilter(ds, { sub: 'u', branchScopeMode: 'SPECIFIC' }, 'b-1')).resolves.toEqual(['b-1']);
    await expect(resolveBranchFilter(ds, { sub: 'u', branchScopeMode: 'SPECIFIC' }, 'b-2')).rejects.toBeInstanceOf(ForbiddenException);
  });
});
