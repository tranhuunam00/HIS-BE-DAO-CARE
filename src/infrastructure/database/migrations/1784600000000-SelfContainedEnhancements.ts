import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bổ sung các tính năng tự chủ 100% (không phụ thuộc cổng bên thứ 3):
 * 1. Xác thực 2 lớp (2FA TOTP RFC 6238) cho tài khoản nhân viên / người dùng D-CARE
 * 2. Đánh giá 5 sao sau buổi khám / khám từ xa WebRTC (his.consultation_ratings)
 */
export class SelfContainedEnhancements1784600000000 implements MigrationInterface {
  name = 'SelfContainedEnhancements1784600000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "his"."users"
        ADD COLUMN IF NOT EXISTS "two_factor_secret" varchar(128) NULL,
        ADD COLUMN IF NOT EXISTS "two_factor_enabled" boolean NOT NULL DEFAULT false,
        ADD COLUMN IF NOT EXISTS "two_factor_verified_at" timestamp with time zone NULL
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."consultation_ratings" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "doctor_id" uuid NULL,
        "appointment_id" uuid NULL,
        "telehealth_session_id" uuid NULL,
        "rating" integer NOT NULL CHECK ("rating" BETWEEN 1 AND 5),
        "tags" jsonb NOT NULL DEFAULT '[]',
        "comment" text NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_consultation_ratings_doctor" ON "his"."consultation_ratings" ("doctor_id", "created_at" DESC)`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_consultation_ratings_session" ON "his"."consultation_ratings" ("telehealth_session_id") WHERE "telehealth_session_id" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_consultation_ratings_appt" ON "his"."consultation_ratings" ("appointment_id") WHERE "appointment_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."UQ_consultation_ratings_appt"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."UQ_consultation_ratings_session"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "his"."IDX_consultation_ratings_doctor"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."consultation_ratings"`);
    await queryRunner.query(`
      ALTER TABLE "his"."users"
        DROP COLUMN IF EXISTS "two_factor_verified_at",
        DROP COLUMN IF EXISTS "two_factor_enabled",
        DROP COLUMN IF EXISTS "two_factor_secret"
    `);
  }
}
