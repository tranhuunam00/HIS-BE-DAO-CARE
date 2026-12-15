import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Quyền nghiệp vụ riêng cho tiếp đón / khám / thu ngân thay cho org:read/org:write,
 * gán cho các vai trò và thu hồi org:read/org:write khỏi PATIENT.
 * Giá trị được đóng băng tại thời điểm viết migration (không import hằng số runtime).
 * CHƯA CHẠY trên DB dùng chung — cần người phụ trách duyệt.
 */
const NEW_PERMISSIONS: Array<[string, string]> = [
  ['patient:read', 'Xem hồ sơ bệnh nhân'],
  ['patient:write', 'Tạo/cập nhật hồ sơ bệnh nhân'],
  ['appointment:read', 'Xem lịch hẹn'],
  ['appointment:write', 'Tạo/cập nhật lịch hẹn'],
  ['visit:read', 'Xem lượt khám và hàng đợi'],
  ['visit:write', 'Tiếp nhận, điều phối, sinh hiệu'],
  ['visit:exam', 'Nhận bệnh nhân và kết thúc khám/thực hiện'],
  ['order:read', 'Xem đơn dịch vụ'],
  ['order:write', 'Chỉ định/cập nhật dịch vụ'],
  ['order:refund', 'Hoàn tiền dịch vụ (đang tắt)'],
  ['payment:read', 'Xem thanh toán'],
  ['payment:write', 'Thu tiền'],
  ['audit:read', 'Xem nhật ký hệ thống'],
];

const ROLE_GRANTS: Record<string, string[]> = {
  ADMIN: NEW_PERMISSIONS.map(([name]) => name),
  RECEPTION: [
    'patient:read', 'patient:write', 'appointment:read', 'appointment:write',
    'visit:read', 'visit:write', 'order:read', 'order:write', 'payment:read', 'payment:write',
  ],
  DOCTOR: ['patient:read', 'appointment:read', 'visit:read', 'visit:write', 'visit:exam', 'order:read', 'order:write'],
  NURSE: ['patient:read', 'appointment:read', 'visit:read', 'visit:write', 'visit:exam', 'order:read', 'order:write'],
  TECHNICIAN: ['patient:read', 'visit:read', 'visit:write', 'visit:exam', 'order:read', 'order:write'],
  ACCOUNTANT: ['patient:read', 'visit:read', 'visit:write', 'order:read', 'payment:read', 'payment:write'],
  PATIENT: ['patient:read', 'patient:write', 'appointment:read', 'appointment:write', 'visit:read'],
};

const PATIENT_REVOKED = ['org:read', 'org:write'];

export class AddWorkflowPermissions1783400000002 implements MigrationInterface {
  name = 'AddWorkflowPermissions1783400000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [name, description] of NEW_PERMISSIONS) {
      await queryRunner.query(
        `INSERT INTO "his"."permissions" ("name", "description") VALUES ($1, $2) ON CONFLICT ("name") DO NOTHING`,
        [name, description],
      );
    }

    for (const [roleName, permissionNames] of Object.entries(ROLE_GRANTS)) {
      await queryRunner.query(
        `INSERT INTO "his"."role_permissions" ("role_id", "permission_id")
         SELECT r.id, p.id FROM "his"."roles" r CROSS JOIN "his"."permissions" p
         WHERE r.name = $1 AND p.name = ANY($2)
         ON CONFLICT DO NOTHING`,
        [roleName, permissionNames],
      );
    }

    await queryRunner.query(
      `DELETE FROM "his"."role_permissions" rp USING "his"."roles" r, "his"."permissions" p
       WHERE rp.role_id = r.id AND rp.permission_id = p.id AND r.name = 'PATIENT' AND p.name = ANY($1)`,
      [PATIENT_REVOKED],
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "his"."role_permissions" ("role_id", "permission_id")
       SELECT r.id, p.id FROM "his"."roles" r CROSS JOIN "his"."permissions" p
       WHERE r.name = 'PATIENT' AND p.name = ANY($1)
       ON CONFLICT DO NOTHING`,
      [PATIENT_REVOKED],
    );
    const names = NEW_PERMISSIONS.map(([name]) => name);
    await queryRunner.query(
      `DELETE FROM "his"."role_permissions" WHERE permission_id IN (SELECT id FROM "his"."permissions" WHERE name = ANY($1))`,
      [names],
    );
    await queryRunner.query(`DELETE FROM "his"."permissions" WHERE name = ANY($1)`, [names]);
  }
}
