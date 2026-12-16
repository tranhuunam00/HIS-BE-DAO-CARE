import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module Care (Gói B): hộ gia đình, chỉ số tại nhà, cảnh báo, chuyển tuyến & hồi chuyển,
 * tiêm chủng, kết quả tự sàng lọc, nhắc uống thuốc.
 * Không thêm quyền mới: API dùng patient:read (bệnh nhân + nhân viên, kiểm hồ sơ ở use case)
 * và emr:read / emr:write (D-CARE Pro).
 */
export class AddCareSchema1784000000000 implements MigrationInterface {
  name = 'AddCareSchema1784000000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`
      CREATE TABLE "his"."households" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(30) NOT NULL,
        "name" varchar(200) NOT NULL,
        "branch_id" uuid,
        "primary_doctor_id" uuid,
        "primary_nurse_id" uuid,
        "environment_note" text,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_households" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_households_code" UNIQUE ("code"),
        CONSTRAINT "FK_households_branch" FOREIGN KEY ("branch_id") REFERENCES "his"."branches"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_households_doctor" FOREIGN KEY ("primary_doctor_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_households_nurse" FOREIGN KEY ("primary_nurse_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL
      )`);

    await q.query(`
      CREATE TABLE "his"."household_members" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "household_id" uuid NOT NULL,
        "patient_id" uuid,
        "display_name" varchar(200),
        "relation" varchar(30) NOT NULL,
        "access" varchar(10) NOT NULL DEFAULT 'VIEW',
        "is_deceased" boolean NOT NULL DEFAULT false,
        "note" varchar(255),
        "bp_threshold_sys" integer,
        "bp_threshold_dia" integer,
        "glucose_threshold" numeric(5,1),
        "discharged_at" date,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_household_members" PRIMARY KEY ("id"),
        CONSTRAINT "FK_household_members_household" FOREIGN KEY ("household_id") REFERENCES "his"."households"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_household_members_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        CONSTRAINT "CHK_household_members_identity" CHECK ("patient_id" IS NOT NULL OR "display_name" IS NOT NULL)
      )`);
    await q.query(
      `CREATE UNIQUE INDEX "UQ_household_members_patient" ON "his"."household_members" ("patient_id") WHERE "patient_id" IS NOT NULL`,
    );
    await q.query(
      `CREATE INDEX "IDX_household_members_household" ON "his"."household_members" ("household_id")`,
    );

    await q.query(`
      CREATE TABLE "his"."home_vitals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "type" varchar(20) NOT NULL,
        "systolic" integer,
        "diastolic" integer,
        "value" numeric(7,2),
        "unit" varchar(20) NOT NULL,
        "source" varchar(10) NOT NULL DEFAULT 'APP',
        "is_abnormal" boolean NOT NULL DEFAULT false,
        "measured_at" TIMESTAMP NOT NULL,
        "note" varchar(255),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_home_vitals" PRIMARY KEY ("id"),
        CONSTRAINT "FK_home_vitals_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX "IDX_home_vitals_patient_type_time" ON "his"."home_vitals" ("patient_id", "type", "measured_at")`,
    );

    await q.query(`
      CREATE TABLE "his"."care_alerts" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "household_id" uuid,
        "level" varchar(10) NOT NULL,
        "kind" varchar(30) NOT NULL,
        "message" varchar(500) NOT NULL,
        "status" varchar(10) NOT NULL DEFAULT 'OPEN',
        "sla_due_at" TIMESTAMP,
        "handled_at" TIMESTAMP,
        "handled_by_name" varchar(200),
        "note" varchar(500),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_care_alerts" PRIMARY KEY ("id"),
        CONSTRAINT "FK_care_alerts_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX "IDX_care_alerts_patient_status" ON "his"."care_alerts" ("patient_id", "status")`,
    );

    await q.query(`
      CREATE TABLE "his"."referrals" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(20) NOT NULL,
        "patient_id" uuid NOT NULL,
        "visit_id" uuid,
        "branch_id" uuid,
        "from_doctor_id" uuid,
        "specialty" varchar(120) NOT NULL,
        "partner_facility_id" uuid,
        "partner_name" varchar(200) NOT NULL,
        "priority" varchar(10) NOT NULL DEFAULT 'ROUTINE',
        "reason" text NOT NULL,
        "diagnosis_codes" jsonb NOT NULL DEFAULT '[]',
        "current_medications" text,
        "attachments" jsonb NOT NULL DEFAULT '[]',
        "status" varchar(20) NOT NULL DEFAULT 'SENT',
        "access_token" uuid NOT NULL,
        "access_expires_at" TIMESTAMP NOT NULL,
        "otp_code" varchar(10) NOT NULL,
        "counter_diagnosis" text,
        "counter_treatment" text,
        "counter_recommendation" text,
        "counter_attachment_url" varchar(500),
        "counter_source" varchar(10),
        "counter_at" TIMESTAMP,
        "reviewed_at" TIMESTAMP,
        "reviewed_by_name" varchar(200),
        "review_note" text,
        "reminded_at" TIMESTAMP,
        "access_log" jsonb NOT NULL DEFAULT '[]',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_referrals" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_referrals_code" UNIQUE ("code"),
        CONSTRAINT "FK_referrals_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_referrals_branch" FOREIGN KEY ("branch_id") REFERENCES "his"."branches"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_referrals_doctor" FOREIGN KEY ("from_doctor_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL
      )`);
    await q.query(
      `CREATE UNIQUE INDEX "UQ_referrals_access_token" ON "his"."referrals" ("access_token")`,
    );
    await q.query(
      `CREATE INDEX "IDX_referrals_patient" ON "his"."referrals" ("patient_id")`,
    );

    await q.query(`
      CREATE TABLE "his"."vaccinations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "vaccine_code" varchar(50) NOT NULL,
        "vaccine_name" varchar(200) NOT NULL,
        "dose_no" integer NOT NULL DEFAULT 1,
        "administered_at" date NOT NULL,
        "place" varchar(200),
        "source" varchar(20) NOT NULL DEFAULT 'SELF_DECLARED',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_vaccinations" PRIMARY KEY ("id"),
        CONSTRAINT "FK_vaccinations_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX "IDX_vaccinations_patient" ON "his"."vaccinations" ("patient_id")`,
    );

    await q.query(`
      CREATE TABLE "his"."screening_results" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "tool_id" varchar(50) NOT NULL,
        "tool_name" varchar(200) NOT NULL,
        "score" numeric(7,2),
        "level" varchar(10) NOT NULL,
        "summary" varchar(500) NOT NULL,
        "answers" jsonb NOT NULL DEFAULT '{}',
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_screening_results" PRIMARY KEY ("id"),
        CONSTRAINT "FK_screening_results_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE INDEX "IDX_screening_results_patient" ON "his"."screening_results" ("patient_id")`,
    );

    await q.query(`
      CREATE TABLE "his"."medication_intakes" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "medication_name" varchar(255) NOT NULL,
        "dose_date" date NOT NULL,
        "slot" varchar(10) NOT NULL,
        "taken_at" TIMESTAMP NOT NULL,
        CONSTRAINT "PK_medication_intakes" PRIMARY KEY ("id"),
        CONSTRAINT "FK_medication_intakes_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await q.query(
      `CREATE UNIQUE INDEX "UQ_medication_intakes_dose" ON "his"."medication_intakes" ("patient_id", "medication_name", "dose_date", "slot")`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    for (const t of [
      'medication_intakes',
      'screening_results',
      'vaccinations',
      'referrals',
      'care_alerts',
      'home_vitals',
      'household_members',
      'households',
    ]) {
      await q.query(`DROP TABLE IF EXISTS "his"."${t}"`);
    }
  }
}
