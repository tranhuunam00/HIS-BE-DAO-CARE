import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Rà soát & đồng bộ câu chữ/bước/pháp lý giữa 9 bài Hướng dẫn & Kiểm soát chất lượng còn lại
 * (`HD-03` BHYT + 8 bài `SOP-KCB-01..03`, `SOP-DV-01..05`) với bộ 39 ảnh PNG thiết kế.
 */
export class SyncRemainingGuidesAndSops1784700000000 implements MigrationInterface {
  name = 'SyncRemainingGuidesAndSops1784700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. HD-03 · Hướng dẫn sử dụng BHYT (ảnh 31)
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             jsonb_set(
               "steps",
               '{3,owner}',
               '"Bác sĩ gia đình"'::jsonb
             ),
             '{5,text}',
             '"Thanh toán tại quầy hoặc trên app; nhận hóa đơn điện tử."'::jsonb
           ),
           "meta" = jsonb_set(
             "meta",
             '{safetyNote}',
             '"Thắc mắc về quyền lợi BHYT: gọi tổng đài 1900 89 89 89 hoặc gửi yêu cầu trên app; bộ phận BHYT tại chi nhánh hỗ trợ trực tiếp."'::jsonb
           )
       WHERE "slug" = 'huong-dan-bhyt' AND jsonb_array_length("steps") >= 6`,
    );

    // 2. SOP-KCB-01 · Quy trình khám tại phòng khám (ảnh 32): bổ sung tổng đài 1900 89 89 89 ở Bước 01
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             "steps",
             '{0,text}',
             '"Chọn bác sĩ, khung giờ trên web, app hoặc qua tổng đài 1900 89 89 89."'::jsonb
           )
       WHERE "slug" = 'kham-tai-phong-kham' AND jsonb_array_length("steps") >= 1`,
    );

    // 3. SOP-KCB-03 · Quy trình khám từ xa (ảnh 34): chuẩn hóa tham chiếu Luật BVDLCN 2025 ở Bước 06 & Căn cứ pháp lý
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             "steps",
             '{5,commitment}',
             '"Đầy đủ như khám trực tiếp; bảo mật theo Luật BVDLCN 2025"'::jsonb
           ),
           "meta" = jsonb_set(
             "meta",
             '{legal,3,code}',
             '"ISO/IEC 27001:2022 · Luật BVDLCN 2025"'::jsonb
           )
       WHERE "slug" = 'kham-tu-xa' AND jsonb_array_length("steps") >= 6`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             "steps",
             '{5,commitment}',
             '"Đầy đủ như khám trực tiếp; bảo mật theo NĐ 13/2023"'::jsonb
           ),
           "meta" = jsonb_set(
             "meta",
             '{legal,3,code}',
             '"ISO/IEC 27001:2022 · NĐ 13/2023"'::jsonb
           )
       WHERE "slug" = 'kham-tu-xa' AND jsonb_array_length("steps") >= 6`,
    );

    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             "steps",
             '{0,text}',
             '"Chọn bác sĩ, khung giờ trên web, app hoặc qua tổng đài."'::jsonb
           )
       WHERE "slug" = 'kham-tai-phong-kham' AND jsonb_array_length("steps") >= 1`,
    );

    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "steps" = jsonb_set(
             jsonb_set(
               "steps",
               '{3,owner}',
               '"Bác sĩ"'::jsonb
             ),
             '{5,text}',
             '"Thanh toán tại quầy; nhận hóa đơn điện tử."'::jsonb
           ),
           "meta" = jsonb_set(
             "meta",
             '{safetyNote}',
             '"Thắc mắc về quyền lợi BHYT: gọi tổng đài hoặc gửi yêu cầu qua Trung tâm hỗ trợ; bộ phận BHYT tại chi nhánh hỗ trợ trực tiếp."'::jsonb
           )
       WHERE "slug" = 'huong-dan-bhyt' AND jsonb_array_length("steps") >= 6`,
    );
  }
}
