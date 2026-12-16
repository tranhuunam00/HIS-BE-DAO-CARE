import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Hồ sơ cá nhân nhân viên (D-CARE Pro trang 60–61):
 * - staff_profile_changes: nhật ký thay đổi; mục học hàm/chuyên khoa/giấy phép chờ Nhân sự duyệt.
 * - staff_public_profiles: thêm trình độ chuyên khoa, cơ sở đào tạo, năm tốt nghiệp,
 *   nhóm chuyên khoa, chuyên khoa sâu, nơi làm việc khác.
 */
export class AddStaffProfileChanges1784100000000 implements MigrationInterface {
  name = 'AddStaffProfileChanges1784100000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "his"."staff_profile_changes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "staff_id" uuid NOT NULL,
        "section" varchar(20) NOT NULL,
        "payload" jsonb NOT NULL,
        "previous" jsonb,
        "status" varchar(12) NOT NULL DEFAULT 'PENDING',
        "requested_at" TIMESTAMP NOT NULL DEFAULT now(),
        "reviewed_by_id" uuid,
        "reviewed_by_name" varchar(200),
        "reviewed_at" TIMESTAMP,
        "review_note" varchar(500),
        CONSTRAINT "PK_staff_profile_changes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_staff_profile_changes_staff" FOREIGN KEY ("staff_id") REFERENCES "his"."staff"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_staff_profile_changes_section" CHECK ("section" IN ('ACADEMIC','SPECIALTY','LICENSE','SELF')),
        CONSTRAINT "CHK_staff_profile_changes_status" CHECK ("status" IN ('PENDING','APPROVED','REJECTED','CANCELLED'))
      )`);
    await q.query(
      `CREATE INDEX "IDX_staff_profile_changes_staff" ON "his"."staff_profile_changes" ("staff_id", "requested_at")`,
    );
    await q.query(
      `CREATE INDEX "IDX_staff_profile_changes_pending" ON "his"."staff_profile_changes" ("requested_at") WHERE "status" = 'PENDING'`,
    );
    await q.query(`
      ALTER TABLE "his"."staff_public_profiles"
        ADD COLUMN IF NOT EXISTS "specialty_level" varchar(10),
        ADD COLUMN IF NOT EXISTS "training_institution" varchar(200),
        ADD COLUMN IF NOT EXISTS "graduation_year" integer,
        ADD COLUMN IF NOT EXISTS "specialty_group" varchar(100),
        ADD COLUMN IF NOT EXISTS "focus_areas" jsonb NOT NULL DEFAULT '[]',
        ADD COLUMN IF NOT EXISTS "other_workplaces" jsonb NOT NULL DEFAULT '[]'`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`
      ALTER TABLE "his"."staff_public_profiles"
        DROP COLUMN IF EXISTS "other_workplaces",
        DROP COLUMN IF EXISTS "focus_areas",
        DROP COLUMN IF EXISTS "specialty_group",
        DROP COLUMN IF EXISTS "graduation_year",
        DROP COLUMN IF EXISTS "training_institution",
        DROP COLUMN IF EXISTS "specialty_level"`);
    await q.query(`DROP TABLE IF EXISTS "his"."staff_profile_changes"`);
  }
}
