import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 1.7 Kết quả cận lâm sàng dạng tệp: PDF/ảnh gắn vào dòng dịch vụ.
 * Nội dung ở bucket MinIO RIÊNG TƯ (storage_key), xem qua link tạm sau khi kiểm quyền.
 */
export class AddOrderItemAttachments1785000000002 implements MigrationInterface {
  name = 'AddOrderItemAttachments1785000000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."order_item_attachments" (
        "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        "order_item_id" uuid NOT NULL REFERENCES "his"."order_items"("id") ON DELETE CASCADE,
        "file_name" varchar(200) NOT NULL,
        "content_type" varchar(100) NOT NULL,
        "byte_size" integer NOT NULL,
        "storage_key" varchar(500) NOT NULL,
        "uploaded_by" uuid NULL,
        "created_at" timestamptz NOT NULL DEFAULT now()
      )`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_order_item_attachments_item" ON "his"."order_item_attachments" ("order_item_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."order_item_attachments"`);
  }
}
