import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ràng buộc toàn vẹn cho luồng tiếp đón - thu ngân.
 * - CHECK trạng thái ở dạng NOT VALID (dữ liệu cũ, vd IN_ROOM, cần dọn trước khi VALIDATE).
 * - Unique: 1 đơn / lượt khám, 1 lượt khám / lịch hẹn, CCCD không trùng.
 * Có bước kiểm tra trước: nếu dữ liệu đang trùng, migration dừng với thông báo rõ ràng.
 * CHƯA CHẠY trên DB dùng chung — cần người phụ trách duyệt.
 */
const STATUS_CHECKS = [
  {
    table: 'patient_visits',
    name: 'CHK_patient_visits_status',
    values: [
      'ADMITTED', 'WAITING', 'WAITING_CLINICAL_EXAM', 'IN_CLINICAL_EXAM', 'CLINICAL_EXAM_DONE',
      'PENDING_PAYMENT', 'WAITING_SERVICE', 'IN_SERVICE', 'ALL_SERVICES_DONE', 'WAITING_RESULTS',
      'WAITING_CONCLUSION', 'IN_CONCLUSION', 'COMPLETED', 'CANCELLED',
    ],
  },
  { table: 'appointments', name: 'CHK_appointments_status', values: ['BOOKED', 'CONFIRMED', 'CHECKED_IN', 'CANCELLED'] },
  { table: 'orders', name: 'CHK_orders_status', values: ['PENDING', 'PAID', 'CANCELLED'] },
  { table: 'order_items', name: 'CHK_order_items_status', values: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] },
  { table: 'payments', name: 'CHK_payments_status', values: ['SUCCESS', 'FAILED'] },
] as const;

const UNIQUE_INDEXES = [
  {
    name: 'UQ_orders_visit_id',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_orders_visit_id" ON "his"."orders" ("visit_id")`,
    preflight: `SELECT visit_id AS value, COUNT(*)::int AS total FROM "his"."orders" GROUP BY visit_id HAVING COUNT(*) > 1`,
    message: 'Có lượt khám đang có nhiều hơn 1 đơn dịch vụ',
  },
  {
    name: 'UQ_patient_visits_appointment_id',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_patient_visits_appointment_id" ON "his"."patient_visits" ("appointment_id") WHERE "appointment_id" IS NOT NULL`,
    preflight: `SELECT appointment_id AS value, COUNT(*)::int AS total FROM "his"."patient_visits" WHERE appointment_id IS NOT NULL GROUP BY appointment_id HAVING COUNT(*) > 1`,
    message: 'Có lịch hẹn được check-in nhiều lần',
  },
  {
    name: 'UQ_patients_cccd',
    sql: `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_patients_cccd" ON "his"."patients" ("cccd") WHERE "cccd" IS NOT NULL AND "cccd" <> ''`,
    preflight: `SELECT cccd AS value, COUNT(*)::int AS total FROM "his"."patients" WHERE cccd IS NOT NULL AND cccd <> '' GROUP BY cccd HAVING COUNT(*) > 1`,
    message: 'Có số CCCD đang trùng giữa nhiều hồ sơ bệnh nhân',
  },
] as const;

export class AddWorkflowIntegrityConstraints1783400000001 implements MigrationInterface {
  name = 'AddWorkflowIntegrityConstraints1783400000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const index of UNIQUE_INDEXES) {
      const duplicates: Array<{ value: string; total: number }> = await queryRunner.query(index.preflight);
      if (duplicates.length > 0) {
        throw new Error(
          `[${index.name}] ${index.message} (${duplicates.length} giá trị). Dọn dữ liệu trùng trước khi chạy migration.`,
        );
      }
    }

    // Chuẩn hóa CCCD rỗng về NULL để không vướng unique
    await queryRunner.query(`UPDATE "his"."patients" SET "cccd" = NULL WHERE "cccd" IS NOT NULL AND btrim("cccd") = ''`);

    for (const index of UNIQUE_INDEXES) {
      await queryRunner.query(index.sql);
    }

    for (const check of STATUS_CHECKS) {
      const list = check.values.map((value) => `'${value}'`).join(', ');
      await queryRunner.query(`
        DO $$ BEGIN
          IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = '${check.name}') THEN
            ALTER TABLE "his"."${check.table}"
              ADD CONSTRAINT "${check.name}" CHECK ("status" IN (${list})) NOT VALID;
          END IF;
        END $$;`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    for (const check of STATUS_CHECKS) {
      await queryRunner.query(`ALTER TABLE "his"."${check.table}" DROP CONSTRAINT IF EXISTS "${check.name}"`);
    }
    for (const index of UNIQUE_INDEXES) {
      await queryRunner.query(`DROP INDEX IF EXISTS "his"."${index.name}"`);
    }
  }
}
