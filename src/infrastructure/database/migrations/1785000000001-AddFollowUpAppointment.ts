import { MigrationInterface, QueryRunner } from 'typeorm';

/** 1.5 Hẹn tái khám: bệnh án giữ liên kết tới lịch hẹn tự tạo khi hoàn tất (tránh tạo trùng). */
export class AddFollowUpAppointment1785000000001 implements MigrationInterface {
  name = 'AddFollowUpAppointment1785000000001';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "his"."medical_records" ADD COLUMN IF NOT EXISTS "follow_up_appointment_id" uuid
        REFERENCES "his"."appointments"("id") ON DELETE SET NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."medical_records" DROP COLUMN IF EXISTS "follow_up_appointment_id"`);
  }
}
