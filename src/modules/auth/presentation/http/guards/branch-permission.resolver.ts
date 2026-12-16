import type { DataSource } from 'typeorm';
import { PatientVisitOrmEntity } from '../../../../reception/infrastructure/database/patient-visit.entity';
import { AppointmentOrmEntity } from '../../../../reception/infrastructure/database/appointment.entity';
import { OrderOrmEntity } from '../../../../billing/infrastructure/database/order.entity';
import {
  ACTIVE_BRANCH_HEADER,
  BranchPermissionSource,
  type BranchPermissionRequirement,
} from '../decorators/require-branch-permission.decorator';

const DEFAULT_ID_PARAM = 'id';

export interface BranchResolvableRequest {
  params?: Record<string, string | undefined>;
  body?: Record<string, unknown>;
  headers?: Record<string, string | string[] | undefined>;
}

/** Kết quả: id chi nhánh; undefined khi thao tác không gắn chi nhánh; null khi không tìm thấy dữ liệu. */
export type ResolvedBranch = string | undefined | null;

const asString = (value: unknown): string | undefined =>
  typeof value === 'string' && value.length > 0 ? value : undefined;

async function branchOfVisit(dataSource: DataSource, visitId?: string): Promise<ResolvedBranch> {
  if (!visitId) return null;
  const visit = await dataSource
    .getRepository(PatientVisitOrmEntity)
    .findOne({ where: { id: visitId }, select: { id: true, branchId: true } });
  return visit?.branchId ?? null;
}

async function branchOfOrder(dataSource: DataSource, orderId?: string): Promise<ResolvedBranch> {
  if (!orderId) return null;
  const order = await dataSource
    .getRepository(OrderOrmEntity)
    .findOne({ where: { id: orderId }, select: { id: true, visitId: true } });
  return order ? branchOfVisit(dataSource, order.visitId) : null;
}

export async function resolveRequestBranch(
  dataSource: DataSource,
  request: BranchResolvableRequest,
  requirement: BranchPermissionRequirement,
): Promise<ResolvedBranch> {
  const idParam = asString(request.params?.[requirement.param ?? DEFAULT_ID_PARAM]);
  switch (requirement.source) {
    case BranchPermissionSource.BODY_BRANCH:
      return asString(request.body?.branchId) ?? null;
    case BranchPermissionSource.VISIT_PARAM:
      return branchOfVisit(dataSource, idParam);
    case BranchPermissionSource.ORDER_PARAM:
      return branchOfOrder(dataSource, idParam);
    case BranchPermissionSource.ORDER_BODY:
      return branchOfOrder(dataSource, asString(request.body?.orderId));
    case BranchPermissionSource.APPOINTMENT_PARAM: {
      if (!idParam) return null;
      const appointment = await dataSource
        .getRepository(AppointmentOrmEntity)
        .findOne({ where: { id: idParam }, select: { id: true, branchId: true } });
      return appointment?.branchId ?? null;
    }
    case BranchPermissionSource.ACTIVE_BRANCH: {
      const header = request.headers?.[ACTIVE_BRANCH_HEADER];
      return asString(Array.isArray(header) ? header[0] : header);
    }
    default:
      return null;
  }
}
