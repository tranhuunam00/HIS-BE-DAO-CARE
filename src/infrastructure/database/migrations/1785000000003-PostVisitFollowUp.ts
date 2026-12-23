import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 2.6 Theo dõi sau khám:
 * - follow_up_calls: việc gọi hỏi thăm 48h sau mỗi lượt khám kết thúc (1 lượt khám = 1 việc).
 * - medication_reminder_logs: đã nhắc uống thuốc buổi nào (chống gửi trùng khi chạy nhiều tiến trình).
 * - consultation_ratings.visit_id: khảo sát hài lòng sau khám tại phòng khám (1 lượt khám = 1 đánh giá).
 */
export class PostVisitFollowUp1785000000003 implements MigrationInterface {
  name = 'PostVisitFollowUp1785000000003';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."follow_up_calls" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "visit_id" uuid NOT NULL UNIQUE REFERENCES "his"."patient_visits"("id") ON DELETE CASCADE,
        "patient_id" uuid NOT NULL REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        "branch_id" uuid NOT NULL,
        "doctor_id" uuid NULL,
        "due_at" timestamptz NOT NULL,
        "status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "outcome_note" text NULL,
        "called_by" uuid NULL,
        "called_at" timestamptz NULL,
        "survey_sent_at" timestamptz NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_follow_up_calls_branch_status_due" ON "his"."follow_up_calls" ("branch_id", "status", "due_at")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."medication_reminder_logs" (
        "patient_id" uuid NOT NULL REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        "dose_date" date NOT NULL,
        "slot" varchar(10) NOT NULL,
        "sent_at" timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY ("patient_id", "dose_date", "slot")
      )`);
    await queryRunner.query(`ALTER TABLE "his"."consultation_ratings" ADD COLUMN IF NOT EXISTS "visit_id" uuid NULL`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_consultation_ratings_visit" ON "his"."consultation_ratings" ("visit_id") WHERE "visit_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."uq_consultation_ratings_visit"`);
    await queryRunner.query(`ALTER TABLE "his"."consultation_ratings" DROP COLUMN IF EXISTS "visit_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."medication_reminder_logs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."follow_up_calls"`);
  }
}
