import { MigrationInterface, QueryRunner } from 'typeorm';

/** Thêm cột meta (jsonb) cho nội dung website: mã quy trình, chỉ tiêu chất lượng, căn cứ pháp lý, bảng hoàn tiền… */
export class AddHealthContentMeta1783900000002 implements MigrationInterface {
  name = 'AddHealthContentMeta1783900000002';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "his"."health_contents" ADD COLUMN IF NOT EXISTS "meta" jsonb NOT NULL DEFAULT '{}'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "his"."health_contents" DROP COLUMN IF EXISTS "meta"`,
    );
  }
}
