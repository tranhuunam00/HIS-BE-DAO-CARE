import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Module Website: gói thành viên, quyền lợi, đăng ký gói, nội dung (thư viện/hỏi đáp/hướng dẫn/chính sách),
 * yêu cầu hỗ trợ, cơ sở liên kết, cấu hình website, hồ sơ công khai bác sĩ/chi nhánh.
 * Quyền website:* / membership:* / support:* (ADMIN có toàn quyền; RECEPTION xử lý đăng ký gói và hỗ trợ).
 * Giá trị được đóng băng tại thời điểm viết migration (không import hằng số runtime).
 */
const WEBSITE_PERMISSIONS: Array<[string, string]> = [
  ['website:read', 'Xem nội dung website'],
  ['website:write', 'Soạn nội dung website'],
  ['membership:read', 'Xem đăng ký gói thành viên'],
  ['membership:write', 'Xử lý đăng ký gói thành viên'],
  ['support:read', 'Xem yêu cầu hỗ trợ'],
  ['support:write', 'Xử lý yêu cầu hỗ trợ'],
];

const ROLE_GRANTS: Record<string, string[]> = {
  RECEPTION: [
    'membership:read',
    'membership:write',
    'support:read',
    'support:write',
  ],
};

export class AddWebsiteContentSchema1783900000000 implements MigrationInterface {
  name = 'AddWebsiteContentSchema1783900000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "his"."membership_packages" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(50) NOT NULL,
        "name" varchar(150) NOT NULL,
        "subtitle" varchar(255),
        "tag" varchar(60),
        "badge" varchar(60),
        "price_amount" numeric(14,0),
        "extra_member_price" numeric(14,0),
        "base_members" integer NOT NULL DEFAULT 1,
        "max_members" integer NOT NULL DEFAULT 1,
        "perks" jsonb NOT NULL DEFAULT '[]',
        "is_featured" boolean NOT NULL DEFAULT false,
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_membership_packages" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_membership_packages_code" UNIQUE ("code"),
        CONSTRAINT "CHK_membership_packages_members" CHECK ("base_members" >= 1 AND "max_members" >= "base_members")
      )`);

    await queryRunner.query(`
      CREATE TABLE "his"."membership_benefits" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "label" varchar(255) NOT NULL,
        "values" jsonb NOT NULL DEFAULT '{}',
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_membership_benefits" PRIMARY KEY ("id")
      )`);

    await queryRunner.query(`
      CREATE TABLE "his"."membership_registrations" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(30) NOT NULL,
        "package_id" uuid NOT NULL,
        "doctor_id" uuid,
        "branch_id" uuid,
        "member_count" integer NOT NULL DEFAULT 1,
        "full_name" varchar(150) NOT NULL,
        "phone" varchar(20) NOT NULL,
        "note" text,
        "user_id" uuid,
        "quoted_amount" numeric(14,0),
        "status" varchar(20) NOT NULL,
        "handled_by" uuid,
        "staff_note" text,
        "activated_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_membership_registrations" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_membership_registrations_code" UNIQUE ("code"),
        CONSTRAINT "CHK_membership_registrations_members" CHECK ("member_count" >= 1),
        CONSTRAINT "FK_membership_registrations_package" FOREIGN KEY ("package_id") REFERENCES "his"."membership_packages"("id") ON DELETE RESTRICT,
        CONSTRAINT "FK_membership_registrations_doctor" FOREIGN KEY ("doctor_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL,
        CONSTRAINT "FK_membership_registrations_branch" FOREIGN KEY ("branch_id") REFERENCES "his"."branches"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_membership_registrations_status" ON "his"."membership_registrations" ("status")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_membership_registrations_doctor" ON "his"."membership_registrations" ("doctor_id", "status")`,
    );

    await queryRunner.query(`
      CREATE TABLE "his"."health_contents" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "kind" varchar(30) NOT NULL,
        "slug" varchar(120) NOT NULL,
        "title" varchar(255) NOT NULL,
        "summary" text,
        "topic" varchar(80),
        "filter_topic" varchar(80),
        "tag" varchar(80),
        "months" varchar(60),
        "month_numbers" jsonb NOT NULL DEFAULT '[]',
        "bullets" jsonb NOT NULL DEFAULT '[]',
        "steps" jsonb NOT NULL DEFAULT '[]',
        "body" jsonb NOT NULL DEFAULT '[]',
        "reading_minutes" integer,
        "reviewer_staff_id" uuid,
        "is_featured" boolean NOT NULL DEFAULT false,
        "show_on_home" boolean NOT NULL DEFAULT false,
        "sort_order" integer NOT NULL DEFAULT 0,
        "is_published" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_health_contents" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_health_contents_slug" UNIQUE ("slug"),
        CONSTRAINT "FK_health_contents_reviewer" FOREIGN KEY ("reviewer_staff_id") REFERENCES "his"."staff"("id") ON DELETE SET NULL
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_health_contents_kind" ON "his"."health_contents" ("kind", "is_published", "sort_order")`,
    );

    await queryRunner.query(`
      CREATE TABLE "his"."support_requests" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "code" varchar(30) NOT NULL,
        "full_name" varchar(150) NOT NULL,
        "phone" varchar(20) NOT NULL,
        "topic" varchar(30) NOT NULL,
        "content" text NOT NULL,
        "user_id" uuid,
        "status" varchar(20) NOT NULL,
        "handled_by" uuid,
        "staff_note" text,
        "resolved_at" TIMESTAMP,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_support_requests" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_support_requests_code" UNIQUE ("code")
      )`);
    await queryRunner.query(
      `CREATE INDEX "IDX_support_requests_status" ON "his"."support_requests" ("status", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE "his"."partner_facilities" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "type" varchar(20) NOT NULL,
        "name" varchar(200) NOT NULL,
        "organization" varchar(200),
        "specialty" varchar(120),
        "province" varchar(100),
        "district" varchar(100),
        "address" varchar(255),
        "phone" varchar(30),
        "working_hours" varchar(120),
        "latitude" numeric(9,6),
        "longitude" numeric(9,6),
        "accepts_referral" boolean NOT NULL DEFAULT false,
        "accepts_insurance" boolean NOT NULL DEFAULT false,
        "open_24h" boolean NOT NULL DEFAULT false,
        "home_delivery" boolean NOT NULL DEFAULT false,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" TIMESTAMP NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_partner_facilities" PRIMARY KEY ("id")
      )`);

    await queryRunner.query(`
      CREATE TABLE "his"."site_settings" (
        "key" varchar(50) NOT NULL,
        "value" jsonb NOT NULL,
        "updated_by" uuid,
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_site_settings" PRIMARY KEY ("key")
      )`);

    await queryRunner.query(`
      CREATE TABLE "his"."staff_public_profiles" (
        "staff_id" uuid NOT NULL,
        "bio" text,
        "languages" jsonb NOT NULL DEFAULT '[]',
        "expertise" jsonb NOT NULL DEFAULT '[]',
        "practice_since_year" integer,
        "family_capacity" integer,
        "is_accepting_families" boolean NOT NULL DEFAULT true,
        "is_listed" boolean NOT NULL DEFAULT true,
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_staff_public_profiles" PRIMARY KEY ("staff_id"),
        CONSTRAINT "FK_staff_public_profiles_staff" FOREIGN KEY ("staff_id") REFERENCES "his"."staff"("id") ON DELETE CASCADE
      )`);

    await queryRunner.query(`
      CREATE TABLE "his"."branch_public_profiles" (
        "branch_id" uuid NOT NULL,
        "region" varchar(20),
        "service_area" varchar(255),
        "latitude" numeric(9,6),
        "longitude" numeric(9,6),
        "updated_at" TIMESTAMP NOT NULL DEFAULT now(),
        CONSTRAINT "PK_branch_public_profiles" PRIMARY KEY ("branch_id"),
        CONSTRAINT "FK_branch_public_profiles_branch" FOREIGN KEY ("branch_id") REFERENCES "his"."branches"("id") ON DELETE CASCADE
      )`);

    for (const [name, description] of WEBSITE_PERMISSIONS) {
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
    const names = WEBSITE_PERMISSIONS.map(([n]) => n);
    await queryRunner.query(
      `DELETE FROM "his"."role_permissions" rp USING "his"."permissions" p WHERE rp.permission_id = p.id AND p.name = ANY($1)`,
      [names],
    );
    await queryRunner.query(
      `DELETE FROM "his"."permissions" WHERE "name" = ANY($1)`,
      [names],
    );
    for (const table of [
      'branch_public_profiles',
      'staff_public_profiles',
      'site_settings',
      'partner_facilities',
      'support_requests',
      'health_contents',
      'membership_registrations',
      'membership_benefits',
      'membership_packages',
    ]) {
      await queryRunner.query(`DROP TABLE IF EXISTS "his"."${table}"`);
    }
  }
}
