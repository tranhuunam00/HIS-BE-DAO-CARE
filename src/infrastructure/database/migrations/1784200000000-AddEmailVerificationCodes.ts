import { MigrationInterface, QueryRunner } from 'typeorm';

/** Mã xác thực 6 số qua email cho đăng ký tài khoản bệnh nhân và quên mật khẩu. */
export class AddEmailVerificationCodes1784200000000 implements MigrationInterface {
  name = 'AddEmailVerificationCodes1784200000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE IF NOT EXISTS "his"."email_verification_codes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "email" varchar(200) NOT NULL,
        "purpose" varchar(20) NOT NULL,
        "code_hash" varchar(128) NOT NULL,
        "expires_at" TIMESTAMP NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        "consumed_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_email_verification_codes" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_email_codes_purpose" CHECK ("purpose" IN ('REGISTER','RESET_PASSWORD'))
      )`);
    await q.query(
      `CREATE INDEX IF NOT EXISTS "IDX_email_codes_lookup" ON "his"."email_verification_codes" ("email", "purpose", "created_at")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP TABLE IF EXISTS "his"."email_verification_codes"`);
  }
}
