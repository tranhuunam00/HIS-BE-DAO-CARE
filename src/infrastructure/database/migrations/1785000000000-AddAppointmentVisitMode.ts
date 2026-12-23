import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1.9 Hình thức khám: cột riêng trên lịch hẹn thay cho tiền tố "[Tại nhà]" trong ghi chú,
 * để portal lọc/điều phối theo hình thức (điều kiện cho khám tại nhà).
 * Lịch cũ: suy ra từ tiền tố ghi chú mà app/website đã ghi.
 */
export class AddAppointmentVisitMode1785000000000 implements MigrationInterface {
  name = 'AddAppointmentVisitMode1785000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "visit_mode" varchar(20) NOT NULL DEFAULT 'CLINIC'`,
    );
    await queryRunner.query(`
      UPDATE "his"."appointments" SET "visit_mode" = CASE
        WHEN "notes" LIKE '[Tại nhà]%' THEN 'HOME'
        WHEN "notes" LIKE '[Phục hồi chức năng]%' THEN 'REHAB'
        WHEN "notes" LIKE '[Từ xa]%' OR "notes" LIKE '[Tư vấn từ xa]%' THEN 'REMOTE'
        ELSE 'CLINIC' END
      WHERE "visit_mode" = 'CLINIC' AND "notes" LIKE '[%'`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_appointments_visit_mode_date" ON "his"."appointments" ("visit_mode", "appointment_date")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."idx_appointments_visit_mode_date"`);
    await queryRunner.query(`ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "visit_mode"`);
  }
}
