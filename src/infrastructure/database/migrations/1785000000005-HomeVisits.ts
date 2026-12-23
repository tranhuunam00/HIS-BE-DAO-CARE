import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 3.1 Khám & dịch vụ tại nhà:
 * - home_visits: yêu cầu / chuyến đi (sàng lọc cấp cứu, đội phân công, checklist theo SOP, mốc lên đường/đến/xong).
 * - home_care_plans: kế hoạch chăm sóc nhiều buổi; mỗi buổi là 1 dòng home_visits (care_plan_id, session_no).
 */
export class HomeVisits1785000000005 implements MigrationInterface {
  name = 'HomeVisits1785000000005';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."home_care_plans" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "patient_id" uuid NOT NULL REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        "branch_id" uuid NOT NULL REFERENCES "his"."branches"("id"),
        "service_type" varchar(30) NOT NULL,
        "title" varchar(255) NOT NULL,
        "total_sessions" integer NOT NULL,
        "interval_days" integer NOT NULL,
        "start_date" date NOT NULL,
        "status" varchar(20) NOT NULL,
        "note" text NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_home_care_plans_patient" ON "his"."home_care_plans" ("patient_id")`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."home_visits" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" varchar(30) NOT NULL,
        "patient_id" uuid NOT NULL REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        "branch_id" uuid NOT NULL REFERENCES "his"."branches"("id"),
        "service_type" varchar(30) NOT NULL,
        "status" varchar(20) NOT NULL,
        "address" varchar(500) NOT NULL,
        "contact_phone" varchar(20) NULL,
        "preferred_date" date NULL,
        "preferred_time" varchar(5) NULL,
        "scheduled_date" date NULL,
        "scheduled_time" varchar(5) NULL,
        "symptoms" text NULL,
        "red_flags" jsonb NOT NULL DEFAULT '[]',
        "lead_staff_id" uuid NULL REFERENCES "his"."staff"("id"),
        "team_staff_ids" jsonb NOT NULL DEFAULT '[]',
        "sop_code" varchar(20) NULL,
        "checklist" jsonb NOT NULL DEFAULT '[]',
        "care_plan_id" uuid NULL REFERENCES "his"."home_care_plans"("id") ON DELETE CASCADE,
        "session_no" integer NULL,
        "departed_at" timestamptz NULL,
        "arrived_at" timestamptz NULL,
        "completed_at" timestamptz NULL,
        "result_note" text NULL,
        "cancel_reason" text NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_home_visits_code" ON "his"."home_visits" ("code")`);
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_home_visits_patient" ON "his"."home_visits" ("patient_id")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_home_visits_branch_status_date" ON "his"."home_visits" ("branch_id", "status", "scheduled_date")`,
    );
    await queryRunner.query(`CREATE INDEX IF NOT EXISTS "idx_home_visits_plan" ON "his"."home_visits" ("care_plan_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."home_visits"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."home_care_plans"`);
  }
}
