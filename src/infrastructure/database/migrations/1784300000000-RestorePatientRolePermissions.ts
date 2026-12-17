import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Khôi phục quyền vai trò PATIENT.
 * Đăng nhập Google (bản trước commit 627e509) ghi đè PATIENT bằng danh sách quyền cũ: mất patient:read/write,
 * appointment:read/write, visit:read, emr:read và có lại org:read/org:write, nên mọi bệnh nhân bị 403
 * khi xem/tạo hồ sơ gia đình. Giá trị đóng băng theo ROLE_WORKFLOW_PERMISSIONS.PATIENT tại thời điểm viết.
 * Idempotent: chạy lại không đổi gì.
 */
const PATIENT_PERMISSIONS = [
  'branch:read',
  'specialty:read',
  'service:read',
  'staff:read',
  'patient:read',
  'patient:write',
  'appointment:read',
  'appointment:write',
  'visit:read',
  'emr:read',
];
const PATIENT_REVOKED = ['org:read', 'org:write'];

export class RestorePatientRolePermissions1784300000000 implements MigrationInterface {
  name = 'RestorePatientRolePermissions1784300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "his"."role_permissions" ("role_id", "permission_id")
       SELECT r.id, p.id FROM "his"."roles" r CROSS JOIN "his"."permissions" p
       WHERE r.name = 'PATIENT' AND p.name = ANY($1)
       ON CONFLICT DO NOTHING`,
      [PATIENT_PERMISSIONS],
    );
    await queryRunner.query(
      `DELETE FROM "his"."role_permissions" rp USING "his"."roles" r, "his"."permissions" p
       WHERE rp.role_id = r.id AND rp.permission_id = p.id AND r.name = 'PATIENT' AND p.name = ANY($1)`,
      [PATIENT_REVOKED],
    );
  }

  public async down(): Promise<void> {
    // Không khôi phục trạng thái lỗi (PATIENT mất quyền, có org:write).
  }
}
