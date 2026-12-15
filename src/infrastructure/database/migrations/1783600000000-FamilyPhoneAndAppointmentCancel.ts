import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1) Cả gia đình dùng chung 1 số điện thoại: bỏ UNIQUE(phone) của hồ sơ bệnh nhân,
 *    giữ index thường để tra cứu theo SĐT.
 * 2) Hủy lịch hẹn có lý do và người hủy (thay cho PUT status=CANCELLED).
 */
export class FamilyPhoneAndAppointmentCancel1783600000000 implements MigrationInterface {
  name = 'FamilyPhoneAndAppointmentCancel1783600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."patients" DROP CONSTRAINT IF EXISTS "UQ_8e8e6b29f954d02d0cf410dbaff"`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "IDX_patients_phone" ON "his"."patients" ("phone")`);

    await queryRunner.query(`ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "cancel_reason" text`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "cancelled_at" TIMESTAMP`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "cancelled_by" uuid`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "cancelled_by_patient" boolean`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "cancelled_by_patient"`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "cancelled_by"`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "cancelled_at"`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "cancel_reason"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."IDX_patients_phone"`);
    // Chỉ khôi phục được UNIQUE nếu không còn hồ sơ dùng chung SĐT
    await queryRunner.query(`ALTER TABLE "his"."patients" ADD CONSTRAINT "UQ_8e8e6b29f954d02d0cf410dbaff" UNIQUE ("phone")`);
  }
}
