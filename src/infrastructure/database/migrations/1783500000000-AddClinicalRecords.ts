import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bệnh án điện tử (giai đoạn 1 – docs/dcare/YEU-CAU.md mục 4):
 * tiền sử + dị ứng bệnh nhân, bệnh án SOAP + chẩn đoán ICD-10, đơn thuốc, SpO2 lượt khám,
 * quyền emr:read / emr:write / allergy:write.
 * Giá trị quyền được đóng băng tại thời điểm viết migration (không import hằng số runtime).
 * CHƯA CHẠY trên DB dùng chung — cần người phụ trách duyệt.
 */
const NEW_PERMISSIONS: Array<[string, string]> = [
  ['emr:read', 'Xem bệnh án điện tử, tiền sử, dị ứng'],
  ['emr:write', 'Ghi bệnh án, chẩn đoán, đơn thuốc'],
  ['allergy:write', 'Cập nhật tiền sử và dị ứng'],
];

const ROLE_GRANTS: Record<string, string[]> = {
  ADMIN: ['emr:read', 'emr:write', 'allergy:write'],
  DOCTOR: ['emr:read', 'emr:write', 'allergy:write'],
  NURSE: ['emr:read', 'allergy:write'],
  TECHNICIAN: ['emr:read'],
  PATIENT: ['emr:read'],
};

export class AddClinicalRecords1783500000000 implements MigrationInterface {
  name = 'AddClinicalRecords1783500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."patients" ADD "medical_history" text`);
    await queryRunner.query(`ALTER TABLE "his"."patients" ADD "family_history" text`);
    await queryRunner.query(`ALTER TABLE "his"."patient_visits" ADD "spo2" integer`);
    await queryRunner.query(
      `ALTER TABLE "his"."patient_visits" ADD CONSTRAINT "CHK_patient_visits_spo2" CHECK ("spo2" IS NULL OR ("spo2" >= 0 AND "spo2" <= 100))`,
    );

    await queryRunner.query(`
      CREATE TABLE "his"."patient_allergies" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "patient_id" uuid NOT NULL,
        "allergen" character varying(255) NOT NULL,
        "allergen_type" character varying NOT NULL,
        "reaction" character varying(255),
        "severity" character varying,
        "note" character varying(255),
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_patient_allergies" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_patient_allergies_type" CHECK ("allergen_type" IN ('DRUG', 'FOOD', 'OTHER')),
        CONSTRAINT "CHK_patient_allergies_severity" CHECK ("severity" IS NULL OR "severity" IN ('MILD', 'MODERATE', 'SEVERE')),
        CONSTRAINT "FK_patient_allergies_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE CASCADE
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_patient_allergies_patient" ON "his"."patient_allergies" ("patient_id")`);

    await queryRunner.query(`
      CREATE TABLE "his"."medical_records" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "visit_id" uuid NOT NULL,
        "patient_id" uuid NOT NULL,
        "doctor_id" uuid,
        "subjective" text,
        "objective" text,
        "assessment" text,
        "plan" text,
        "advice" text,
        "follow_up_date" date,
        "follow_up_note" character varying(255),
        "status" character varying NOT NULL DEFAULT 'DRAFT',
        "finalized_at" TIMESTAMP,
        "finalized_by_user_id" uuid,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_medical_records" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_medical_records_visit" UNIQUE ("visit_id"),
        CONSTRAINT "CHK_medical_records_status" CHECK ("status" IN ('DRAFT', 'FINALIZED')),
        CONSTRAINT "FK_medical_records_visit" FOREIGN KEY ("visit_id") REFERENCES "his"."patient_visits"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_medical_records_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE NO ACTION,
        CONSTRAINT "FK_medical_records_doctor" FOREIGN KEY ("doctor_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_medical_records_patient" ON "his"."medical_records" ("patient_id")`);

    await queryRunner.query(`
      CREATE TABLE "his"."medical_record_diagnoses" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "medical_record_id" uuid NOT NULL,
        "icd10_id" uuid,
        "code" character varying,
        "name" character varying(255) NOT NULL,
        "is_primary" boolean NOT NULL DEFAULT false,
        "note" character varying(255),
        "sort_order" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_medical_record_diagnoses" PRIMARY KEY ("id"),
        CONSTRAINT "FK_medical_record_diagnoses_record" FOREIGN KEY ("medical_record_id") REFERENCES "his"."medical_records"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_medical_record_diagnoses_icd10" FOREIGN KEY ("icd10_id") REFERENCES "his"."icd10_codes"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_medical_record_diagnoses_record" ON "his"."medical_record_diagnoses" ("medical_record_id")`);
    // Mỗi bệnh án tối đa 1 chẩn đoán chính
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_medical_record_diagnoses_primary" ON "his"."medical_record_diagnoses" ("medical_record_id") WHERE "is_primary" = true`,
    );

    await queryRunner.query(`
      CREATE TABLE "his"."prescriptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "visit_id" uuid NOT NULL,
        "patient_id" uuid NOT NULL,
        "doctor_id" uuid,
        "note" text,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_prescriptions" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_prescriptions_visit" UNIQUE ("visit_id"),
        CONSTRAINT "FK_prescriptions_visit" FOREIGN KEY ("visit_id") REFERENCES "his"."patient_visits"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_prescriptions_patient" FOREIGN KEY ("patient_id") REFERENCES "his"."patients"("id") ON DELETE NO ACTION,
        CONSTRAINT "FK_prescriptions_doctor" FOREIGN KEY ("doctor_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_prescriptions_patient" ON "his"."prescriptions" ("patient_id")`);

    await queryRunner.query(`
      CREATE TABLE "his"."prescription_items" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "prescription_id" uuid NOT NULL,
        "medication_id" uuid,
        "medication_name" character varying(255) NOT NULL,
        "active_ingredient" character varying(255),
        "concentration" character varying,
        "unit" character varying,
        "quantity" numeric(10,2) NOT NULL DEFAULT 0,
        "dosage" character varying(255),
        "days" integer,
        "route" character varying,
        "note" character varying(255),
        "allergy_override_reason" character varying(255),
        "sort_order" integer NOT NULL DEFAULT 0,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_prescription_items" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_prescription_items_quantity" CHECK ("quantity" >= 0),
        CONSTRAINT "FK_prescription_items_prescription" FOREIGN KEY ("prescription_id") REFERENCES "his"."prescriptions"("id") ON DELETE CASCADE,
        CONSTRAINT "FK_prescription_items_medication" FOREIGN KEY ("medication_id") REFERENCES "his"."medications"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(`CREATE INDEX "IDX_prescription_items_prescription" ON "his"."prescription_items" ("prescription_id")`);

    for (const [name, description] of NEW_PERMISSIONS) {
      await queryRunner.query(
        `INSERT INTO "his"."permissions" ("name", "description") VALUES ($1, $2) ON CONFLICT ("name") DO NOTHING`,
        [name, description],
      );
    }
    for (const [roleName, permissionNames] of Object.entries(ROLE_GRANTS)) {
      await queryRunner.query(
        `INSERT INTO "his"."role_permissions" ("role_id", "permission_id")
         SELECT r.id, p.id FROM "his"."roles" r CROSS JOIN "his"."permissions" p
         WHERE r.name = $1 AND p.name = ANY($2)
         ON CONFLICT DO NOTHING`,
        [roleName, permissionNames],
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const names = NEW_PERMISSIONS.map(([name]) => name);
    await queryRunner.query(
      `DELETE FROM "his"."role_permissions" WHERE permission_id IN (SELECT id FROM "his"."permissions" WHERE name = ANY($1))`,
      [names],
    );
    await queryRunner.query(`DELETE FROM "his"."permissions" WHERE name = ANY($1)`, [names]);

    await queryRunner.query(`DROP TABLE "his"."prescription_items"`);
    await queryRunner.query(`DROP TABLE "his"."prescriptions"`);
    await queryRunner.query(`DROP TABLE "his"."medical_record_diagnoses"`);
    await queryRunner.query(`DROP TABLE "his"."medical_records"`);
    await queryRunner.query(`DROP TABLE "his"."patient_allergies"`);
    await queryRunner.query(`ALTER TABLE "his"."patient_visits" DROP CONSTRAINT "CHK_patient_visits_spo2"`);
    await queryRunner.query(`ALTER TABLE "his"."patient_visits" DROP COLUMN "spo2"`);
    await queryRunner.query(`ALTER TABLE "his"."patients" DROP COLUMN "family_history"`);
    await queryRunner.query(`ALTER TABLE "his"."patients" DROP COLUMN "medical_history"`);
  }
}
