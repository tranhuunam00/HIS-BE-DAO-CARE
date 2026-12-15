import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * - Hợp thức hóa cột appointments.specialty_id (đã có trên DB nhưng chưa có migration).
 * - Thêm khóa ngoại còn thiếu ở dạng NOT VALID: chỉ ràng buộc dữ liệu mới,
 *   dữ liệu cũ được kiểm sau bằng VALIDATE CONSTRAINT khi đã dọn dẹp.
 * CHƯA CHẠY trên DB dùng chung — cần người phụ trách duyệt.
 */
const SPECIALTY_FK_TABLES = ['appointments', 'services', 'rooms', 'icd10_codes', 'staff_assignments'] as const;

const USER_FKS = [
  { table: 'audit_logs', column: 'user_id', name: 'FK_audit_logs_user_id' },
  { table: 'users', column: 'locked_by', name: 'FK_users_locked_by' },
] as const;

export class AddSpecialtyAndAuditForeignKeys1783400000000 implements MigrationInterface {
  name = 'AddSpecialtyAndAuditForeignKeys1783400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "specialty_id" uuid`);

    for (const table of SPECIALTY_FK_TABLES) {
      await queryRunner.query(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'FK_${table}_specialty_id') THEN
            ALTER TABLE "his"."${table}"
              ADD CONSTRAINT "FK_${table}_specialty_id" FOREIGN KEY ("specialty_id")
              REFERENCES "his"."specialties"("id") ON DELETE SET NULL NOT VALID;
          END IF;
        END $$;`);
    }

    for (const fk of USER_FKS) {
      await queryRunner.query(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${fk.name}') THEN
            ALTER TABLE "his"."${fk.table}"
              ADD CONSTRAINT "${fk.name}" FOREIGN KEY ("${fk.column}")
              REFERENCES "his"."users"("id") ON DELETE SET NULL NOT VALID;
          END IF;
        END $$;`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const fk of USER_FKS) {
      await queryRunner.query(`ALTER TABLE "his"."${fk.table}" DROP CONSTRAINT IF EXISTS "${fk.name}"`);
    }
    for (const table of SPECIALTY_FK_TABLES) {
      await queryRunner.query(`ALTER TABLE "his"."${table}" DROP CONSTRAINT IF EXISTS "FK_${table}_specialty_id"`);
    }
    // Không xóa cột appointments.specialty_id: cột đã tồn tại trước migration này.
  }
}
