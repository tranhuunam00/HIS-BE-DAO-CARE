import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Tệp đính kèm kết quả từ hệ thống ngoài (phiếu PDF D-RADS), lưu theo phiên bản kết quả.
 * Nội dung nằm ở bucket MinIO RIÊNG TƯ (storage_key), không có URL công khai;
 * app lấy link tạm (presigned) sau khi kiểm chủ lượt khám.
 */
export class AddExternalOrderAttachments1784900000000 implements MigrationInterface {
  name = 'AddExternalOrderAttachments1784900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."external_order_attachments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "external_order_id" uuid NOT NULL REFERENCES "his"."external_orders"("id") ON DELETE CASCADE,
        "result_version" integer NOT NULL,
        "kind" varchar(30) NOT NULL,
        "content_type" varchar(100) NOT NULL,
        "sha256" varchar(64) NOT NULL,
        "byte_size" integer NOT NULL,
        "storage_key" varchar(500) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "uq_external_order_attachments_version_kind" UNIQUE ("external_order_id", "result_version", "kind")
      )`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP TABLE IF EXISTS "his"."external_order_attachments"`,
    );
  }
}
