import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../permissions.guard';
import { RoleOrmEntity } from '../../../../infrastructure/database/role.entity';
import { ScopedPermissionOrmEntity } from '../../../../infrastructure/database/scoped-permission.entity';
import { UserBranchScopeOrmEntity } from '../../../../infrastructure/database/user-branch-scope.entity';
import { PatientVisitOrmEntity } from '../../../../../reception/infrastructure/database/patient-visit.entity';
import { OrderOrmEntity } from '../../../../../billing/infrastructure/database/order.entity';
import { REQUIRE_PERMISSIONS_KEY } from '../../decorators/require-permissions.decorator';
import {
  BranchPermissionSource,
  REQUIRE_BRANCH_PERMISSION_KEY,
  type BranchPermissionRequirement,
} from '../../decorators/require-branch-permission.decorator';

const BRANCH = 'branch-hbt';
const user = { sub: 'user-1', roleId: 'role-reception', roleName: 'RECEPTION', branchScopeMode: 'SPECIFIC' };

function setup(requirement: BranchPermissionRequirement, matrix: Record<string, boolean>, data: { visits?: any[]; orders?: any[] }) {
  const repos = new Map<unknown, any>([
    [RoleOrmEntity, { findOne: jest.fn(async () => ({ name: 'RECEPTION', permissions: [{ name: 'payment:write' }] })) }],
    [ScopedPermissionOrmEntity, { find: jest.fn(async () => [{ branchId: BRANCH, roleId: user.roleId, userId: null, ...matrix }]) }],
    [UserBranchScopeOrmEntity, { find: jest.fn(async () => [{ userId: user.sub, branchId: BRANCH }]) }],
    [PatientVisitOrmEntity, { findOne: jest.fn(async ({ where }: any) => (data.visits ?? []).find((v) => v.id === where.id) ?? null) }],
    [OrderOrmEntity, { findOne: jest.fn(async ({ where }: any) => (data.orders ?? []).find((o) => o.id === where.id) ?? null) }],
  ]);
  const dataSource = { getRepository: jest.fn((entity: unknown) => repos.get(entity)) } as any;
  const reflector = {
    getAllAndOverride: jest.fn((key: string) =>
      key === REQUIRE_PERMISSIONS_KEY ? ['payment:write'] : key === REQUIRE_BRANCH_PERMISSION_KEY ? requirement : undefined,
    ),
  } as unknown as Reflector;
  return new PermissionsGuard(reflector, dataSource);
}

const context = (request: any) =>
  ({ getHandler: () => null, getClass: () => null, switchToHttp: () => ({ getRequest: () => request }) }) as any;

describe('PermissionsGuard – branch permission matrix', () => {
  const paymentRequirement = { anyOf: ['canCollectPayment'], source: BranchPermissionSource.ORDER_BODY } as BranchPermissionRequirement;
  const data = { visits: [{ id: 'visit-1', branchId: BRANCH }], orders: [{ id: 'order-1', visitId: 'visit-1' }] };

  it('blocks payment by a role that has payment:write but no canCollectPayment at the branch', async () => {
    const guard = setup(paymentRequirement, { canCheckIn: true }, data);
    await expect(guard.canActivate(context({ user, body: { orderId: 'order-1' } }))).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows payment when the branch matrix grants canCollectPayment', async () => {
    const guard = setup(paymentRequirement, { canCollectPayment: true }, data);
    await expect(guard.canActivate(context({ user, body: { orderId: 'order-1' } }))).resolves.toBe(true);
  });

  it('lets the use case answer 404 when the order does not exist', async () => {
    const guard = setup(paymentRequirement, {}, data);
    await expect(guard.canActivate(context({ user, body: { orderId: 'missing' } }))).resolves.toBe(true);
  });
});
