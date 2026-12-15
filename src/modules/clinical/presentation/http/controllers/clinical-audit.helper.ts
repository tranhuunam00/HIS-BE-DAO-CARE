import type { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { AUDIT_LOG_MODULE, type AuditLogAction } from '../../../../auth/domain/constants/auth.constants';

/** Ghi nhật ký thao tác bệnh án (NĐ 13/2023: truy vết ai sửa dữ liệu y tế). */
export async function writeClinicalAudit(
  audit: CreateAuditLogUseCase,
  req: any,
  action: AuditLogAction,
  description: string,
): Promise<void> {
  const user = req?.user;
  await audit.execute({
    userId: user?.sub,
    userName: user?.staffName || user?.username || user?.email,
    userRole: user?.roleName || 'N/A',
    action,
    module: AUDIT_LOG_MODULE.CLINICAL,
    description,
    ipAddress: req?.ip,
  });
}
