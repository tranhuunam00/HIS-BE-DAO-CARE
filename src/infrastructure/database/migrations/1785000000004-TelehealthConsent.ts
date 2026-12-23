import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 3.2 Khám từ xa:
 * - telehealth_conditions: danh mục bệnh được khám từ xa (danh sách khởi tạo để phòng khám rà soát,
 *   quản trị viên sửa/bật/tắt trên trang quản trị theo quy định hiện hành).
 * - telehealth_consents: người bệnh chọn lý do khám + đồng ý điều khoản trước khi vào phòng gọi.
 * - telehealth_sessions.consent_id / condition_name: bác sĩ thấy lý do khám khi nhận cuộc gọi.
 */
const SEED: Array<[string, string, string]> = [
  ['I10', 'Tăng huyết áp', 'Tim mạch – chuyển hóa'],
  ['E11', 'Đái tháo đường type 2', 'Tim mạch – chuyển hóa'],
  ['E78', 'Rối loạn lipid máu', 'Tim mạch – chuyển hóa'],
  ['I25', 'Bệnh tim thiếu máu cục bộ mạn (đã ổn định)', 'Tim mạch – chuyển hóa'],
  ['E07', 'Bệnh tuyến giáp đang điều trị ổn định', 'Tim mạch – chuyển hóa'],
  ['J45', 'Hen phế quản', 'Hô hấp – dị ứng'],
  ['J44', 'Bệnh phổi tắc nghẽn mạn tính (COPD)', 'Hô hấp – dị ứng'],
  ['J30', 'Viêm mũi dị ứng', 'Hô hấp – dị ứng'],
  ['L20', 'Viêm da cơ địa', 'Da liễu'],
  ['K21', 'Trào ngược dạ dày – thực quản', 'Tiêu hóa – gan'],
  ['B18', 'Viêm gan virus mạn', 'Tiêu hóa – gan'],
  ['N18', 'Bệnh thận mạn', 'Thận'],
  ['M17', 'Thoái hóa khớp gối', 'Cơ xương khớp'],
  ['F32', 'Trầm cảm (theo dõi điều trị)', 'Sức khỏe tâm thần'],
  ['F41', 'Rối loạn lo âu (theo dõi điều trị)', 'Sức khỏe tâm thần'],
  ['Z09', 'Tái khám, theo dõi sau điều trị', 'Tư vấn – theo dõi'],
  ['Z71', 'Tư vấn sức khỏe, giải thích kết quả xét nghiệm', 'Tư vấn – theo dõi'],
];

export class TelehealthConsent1785000000004 implements MigrationInterface {
  name = 'TelehealthConsent1785000000004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."telehealth_conditions" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "code" varchar(20) NOT NULL,
        "name" varchar(255) NOT NULL,
        "group_name" varchar(100) NULL,
        "note" text NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "sort_order" integer NOT NULL DEFAULT 0
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "uq_telehealth_conditions_code" ON "his"."telehealth_conditions" ("code")`,
    );
    for (const [i, [code, name, group]] of SEED.entries()) {
      await queryRunner.query(
        `INSERT INTO "his"."telehealth_conditions" ("code", "name", "group_name", "sort_order")
         VALUES ($1, $2, $3, $4) ON CONFLICT ("code") DO NOTHING`,
        [code, name, group, (i + 1) * 10],
      );
    }
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."telehealth_consents" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "patient_id" uuid NOT NULL REFERENCES "his"."patients"("id") ON DELETE CASCADE,
        "condition_code" varchar(20) NOT NULL,
        "condition_name" varchar(255) NOT NULL,
        "symptom_note" text NULL,
        "terms_version" varchar(20) NOT NULL,
        "consented_by" uuid NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_telehealth_consents_patient_created" ON "his"."telehealth_consents" ("patient_id", "created_at" DESC)`,
    );
    await queryRunner.query(`ALTER TABLE "his"."telehealth_sessions" ADD COLUMN IF NOT EXISTS "consent_id" uuid NULL`);
    await queryRunner.query(`ALTER TABLE "his"."telehealth_sessions" ADD COLUMN IF NOT EXISTS "condition_name" varchar(255) NULL`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "his"."telehealth_sessions" DROP COLUMN IF EXISTS "condition_name"`);
    await queryRunner.query(`ALTER TABLE "his"."telehealth_sessions" DROP COLUMN IF EXISTS "consent_id"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."telehealth_consents"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."telehealth_conditions"`);
  }
}
