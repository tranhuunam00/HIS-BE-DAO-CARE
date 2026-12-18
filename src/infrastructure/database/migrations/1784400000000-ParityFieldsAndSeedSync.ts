import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bổ sung các trường dữ liệu phục vụ đồng bộ 100% giao diện & tính năng theo Design:
 * - appointments.symptom_images: ảnh triệu chứng / chỉ số máy đo người bệnh đính kèm khi đặt lịch
 * - membership_registrations.payment_method & household_id: phương thức thanh toán chọn trên Web/App & hộ liên kết
 * - staff_public_profiles.five_star_rate: tỷ lệ đánh giá 5 sao công khai
 * - Đồng bộ nội dung HD-01 và HD-02 khớp ảnh thiết kế (với rollback 2 chiều đầy đủ)
 */
export class ParityFieldsAndSeedSync1784400000000 implements MigrationInterface {
  name = 'ParityFieldsAndSeedSync1784400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "his"."appointments" ADD COLUMN IF NOT EXISTS "symptom_images" jsonb NOT NULL DEFAULT '[]'`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."membership_registrations" ADD COLUMN IF NOT EXISTS "payment_method" varchar(30) NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."membership_registrations" ADD COLUMN IF NOT EXISTS "household_id" uuid NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."staff_public_profiles" ADD COLUMN IF NOT EXISTS "five_star_rate" numeric(5,2) NULL`,
    );

    // Đồng bộ HD-01 (Bước 04 Xác thực số điện thoại + tóm tắt nhắc lịch tự động)
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "summary" = $1,
           "steps" = jsonb_set(
             jsonb_set(
               "steps",
               '{3,title}',
               '"Xác thực số điện thoại"'::jsonb
             ),
             '{3,text}',
             '"Nhập thông tin liên hệ và xác thực (số điện thoại / tài khoản); hồ sơ được tạo tự động nếu chưa có tài khoản."'::jsonb
           )
       WHERE "slug" = 'huong-dan-dat-lich' AND jsonb_array_length("steps") >= 4`,
      [
        'Đặt lịch qua website, app D-CARE hoặc tổng đài theo cùng một quy trình: chọn hình thức khám, bác sĩ và giờ phù hợp, xác thực số điện thoại và nhận nhắc lịch tự động.',
      ],
    );

    // Đồng bộ HD-02 (Phạm vi Tại quầy · App · Web + Bước 3 chọn phương thức khớp Design)
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "meta" = jsonb_set("meta", '{scope}', '"Tại quầy · App · Web"'::jsonb),
           "steps" = jsonb_set(
             "steps",
             '{2,text}',
             '"VNPay, ví MoMo, thẻ nội địa, thẻ quốc tế trên app/web; tiền mặt hoặc quẹt thẻ tại quầy."'::jsonb
           )
       WHERE "slug" = 'huong-dan-thanh-toan' AND jsonb_array_length("steps") >= 3`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "meta" = jsonb_set("meta", '{scope}', '"Tại quầy"'::jsonb),
           "steps" = jsonb_set(
             "steps",
             '{2,text}',
             '"Tiền mặt, quẹt thẻ hoặc chuyển khoản tại quầy thu ngân của chi nhánh."'::jsonb
           )
       WHERE "slug" = 'huong-dan-thanh-toan' AND jsonb_array_length("steps") >= 3`,
    );

    await queryRunner.query(
      `UPDATE "his"."health_contents"
       SET "summary" = $1,
           "steps" = jsonb_set(
             jsonb_set(
               "steps",
               '{3,title}',
               '"Nhập thông tin liên hệ"'::jsonb
             ),
             '{3,text}',
             '"Nhập họ tên và số điện thoại; hồ sơ được tạo tự động nếu chưa có tài khoản."'::jsonb
           )
       WHERE "slug" = 'huong-dan-dat-lich' AND jsonb_array_length("steps") >= 4`,
      [
        'Đặt lịch qua website, app D-CARE hoặc tổng đài theo cùng một quy trình: chọn hình thức khám, bác sĩ và giờ phù hợp, nhập số điện thoại và nhận xác nhận lịch hẹn.',
      ],
    );

    await queryRunner.query(
      `ALTER TABLE "his"."staff_public_profiles" DROP COLUMN IF EXISTS "five_star_rate"`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."membership_registrations" DROP COLUMN IF EXISTS "household_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."membership_registrations" DROP COLUMN IF EXISTS "payment_method"`,
    );
    await queryRunner.query(
      `ALTER TABLE "his"."appointments" DROP COLUMN IF EXISTS "symptom_images"`,
    );
  }
}
