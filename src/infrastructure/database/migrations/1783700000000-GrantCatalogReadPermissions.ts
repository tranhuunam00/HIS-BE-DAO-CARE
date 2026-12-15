import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Cho nhân viên lâm sàng tra cứu danh mục khi khám:
 * - DOCTOR: icd10:read (chẩn đoán), medication:read (kê đơn), service:read (chỉ định)
 * - NURSE: icd10:read, medication:read, service:read
 * - RECEPTION: service:read (chọn dịch vụ khám khi tiếp đón)
 * Giá trị được đóng băng tại thời điểm viết migration (không import hằng số runtime).
 */
const CATALOG_PERMISSIONS: Array<[string, string]> = [
  ['icd10:read', 'Xem danh mục ICD-10'],
  ['medication:read', 'Xem danh mục thuốc'],
  ['service:read', 'Xem dịch vụ kỹ thuật'],
];

const ROLE_GRANTS: Record<string, string[]> = {
  DOCTOR: ['icd10:read', 'medication:read', 'service:read'],
  NURSE: ['icd10:read', 'medication:read', 'service:read'],
  RECEPTION: ['service:read'],
};

export class GrantCatalogReadPermissions1783700000000 implements MigrationInterface {
  name = 'GrantCatalogReadPermissions1783700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [name, description] of CATALOG_PERMISSIONS) {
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
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const [roleName, permissionNames] of Object.entries(ROLE_GRANTS)) {
      await queryRunner.query(
        `DELETE FROM "his"."role_permissions" rp USING "his"."roles" r, "his"."permissions" p
         WHERE rp.role_id = r.id AND rp.permission_id = p.id AND r.name = $1 AND p.name = ANY($2)`,
        [roleName, permissionNames],
      );
    }
  }
}
