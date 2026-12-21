import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Kết nối phần mềm ngoài (đầu tiên: D-RADS đọc kết quả CĐHA), hợp đồng: docs/dcare/KET-NOI-DRADS.md.
 * Chỉ thêm bảng mới, không sửa bảng lõi (order_items giữ nguyên).
 * - integration_systems: bật/tắt từng hệ thống, giới hạn chi nhánh (URL + khoá ở .env)
 * - integration_mappings: dịch vụ D-CARE -> MÃ bên ngoài (không dùng id nội bộ của họ)
 * - external_orders: dòng chỉ định <-> ca bên ngoài, trạng thái đồng bộ
 * - external_order_results: lịch sử phiên bản kết quả
 * - integration_inbound_events: sự kiện đã nhận (chống xử lý lặp)
 */
export class AddExternalIntegrations1784800000000 implements MigrationInterface {
  name = 'AddExternalIntegrations1784800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."integration_systems" (
        "code" varchar(30) PRIMARY KEY,
        "name" varchar(100) NOT NULL,
        "is_enabled" boolean NOT NULL DEFAULT false,
        "enabled_branch_ids" jsonb NOT NULL DEFAULT '[]',
        "updated_by_user_id" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(`
      INSERT INTO "his"."integration_systems" ("code", "name", "is_enabled")
      VALUES ('DRADS', 'D-RADS (đọc kết quả chẩn đoán hình ảnh)', false)
      ON CONFLICT ("code") DO NOTHING`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."integration_mappings" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "system_code" varchar(30) NOT NULL REFERENCES "his"."integration_systems"("code") ON DELETE CASCADE,
        "entity_type" varchar(30) NOT NULL,
        "local_id" uuid NOT NULL,
        "external_code" varchar(100) NOT NULL,
        "extra" jsonb NOT NULL DEFAULT '{}',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_integration_mappings" UNIQUE ("system_code", "entity_type", "local_id")
      )`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."external_orders" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "system_code" varchar(30) NOT NULL REFERENCES "his"."integration_systems"("code"),
        "order_item_id" uuid NOT NULL REFERENCES "his"."order_items"("id") ON DELETE CASCADE,
        "accession_no" varchar(100) NOT NULL,
        "external_case_id" varchar(100) NULL,
        "external_status" varchar(30) NULL,
        "external_status_label" varchar(100) NULL,
        "result_version" integer NOT NULL DEFAULT 0,
        "last_launched_by_staff_id" uuid NULL REFERENCES "his"."staff"("id") ON DELETE SET NULL,
        "last_launched_at" timestamptz NULL,
        "last_event_at" timestamptz NULL,
        "last_error" text NULL,
        "cancel_pending" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_external_orders_item" UNIQUE ("system_code", "order_item_id")
      )`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."external_order_results" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "external_order_id" uuid NOT NULL REFERENCES "his"."external_orders"("id") ON DELETE CASCADE,
        "version" integer NOT NULL,
        "findings_text" text NULL,
        "conclusion" text NULL,
        "recommendation" text NULL,
        "reader" jsonb NULL,
        "approved_at" timestamptz NULL,
        "raw" jsonb NOT NULL DEFAULT '{}',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_external_order_results_version" UNIQUE ("external_order_id", "version")
      )`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."integration_inbound_events" (
        "event_id" varchar(64) PRIMARY KEY,
        "system_code" varchar(30) NOT NULL,
        "type" varchar(50) NOT NULL,
        "payload" jsonb NOT NULL,
        "received_at" timestamptz NOT NULL DEFAULT now()
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "his"."integration_inbound_events"`,
    );
    await queryRunner.query(
      `DROP TABLE IF EXISTS "his"."external_order_results"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."external_orders"`);
    await queryRunner.query(
      `DROP TABLE IF EXISTS "his"."integration_mappings"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."integration_systems"`);
  }
}
