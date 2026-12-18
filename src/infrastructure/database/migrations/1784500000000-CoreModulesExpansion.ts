import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Mở rộng CSDL cho 4 phân hệ lớn tự chủ 100%:
 * 1. Realtime Chat, WebRTC Telehealth & Push Tokens
 * 2. Nhà thuốc GPP / Kho dược nội bộ (Kho, Lô/HSD, Xuất-Nhập-Tồn FEFO, Cấp phát đơn)
 * 3. Hub chuỗi (KPI/Hòa vốn, Cấu hình & Bảng lương 3P, Chiến dịch CRM)
 * 4. Cổng Doanh nghiệp Khám sức khỏe (Khách hàng DN, Hợp đồng, Danh sách & Kết quả KSK)
 */
export class CoreModulesExpansion1784500000000 implements MigrationInterface {
  name = 'CoreModulesExpansion1784500000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 1. REALTIME CHAT + TELEHEALTH + PUSH TOKENS
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."care_conversations" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "household_id" uuid NULL,
        "patient_id" uuid NOT NULL,
        "assigned_staff_id" uuid NULL,
        "branch_id" uuid NULL,
        "title" varchar(200) NOT NULL,
        "last_message_at" timestamp with time zone NULL,
        "last_message_preview" text NULL,
        "unread_patient" integer NOT NULL DEFAULT 0,
        "unread_staff" integer NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'OPEN',
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_care_conversations_patient" ON "his"."care_conversations" ("patient_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_care_conversations_branch" ON "his"."care_conversations" ("branch_id", "last_message_at" DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."care_messages" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "conversation_id" uuid NOT NULL REFERENCES "his"."care_conversations"("id") ON DELETE CASCADE,
        "sender_user_id" uuid NOT NULL,
        "sender_role" varchar(20) NOT NULL,
        "sender_name" varchar(150) NOT NULL,
        "kind" varchar(20) NOT NULL DEFAULT 'TEXT',
        "content" text NOT NULL,
        "attachments" jsonb NOT NULL DEFAULT '[]',
        "read_at" timestamp with time zone NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_care_messages_conv" ON "his"."care_messages" ("conversation_id", "created_at")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."telehealth_sessions" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "room_code" varchar(40) NOT NULL UNIQUE,
        "appointment_id" uuid NULL,
        "patient_id" uuid NOT NULL,
        "doctor_id" uuid NULL,
        "status" varchar(20) NOT NULL DEFAULT 'WAITING',
        "started_at" timestamp with time zone NULL,
        "ended_at" timestamp with time zone NULL,
        "duration_seconds" integer NULL,
        "call_summary" text NULL,
        "created_by" uuid NOT NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_telehealth_patient" ON "his"."telehealth_sessions" ("patient_id", "created_at" DESC)`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."push_tokens" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "user_id" uuid NOT NULL,
        "platform" varchar(20) NOT NULL,
        "token" text NOT NULL,
        "is_active" boolean NOT NULL DEFAULT true,
        "last_seen_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_push_tokens_user_token" UNIQUE ("user_id", "token")
      )
    `);

    // 2. PHARMACY / KHO DUOC NOI BO
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."pharmacy_warehouses" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "branch_id" uuid NOT NULL,
        "code" varchar(40) NOT NULL UNIQUE,
        "name" varchar(150) NOT NULL,
        "type" varchar(20) NOT NULL DEFAULT 'DISPENSARY',
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pharmacy_warehouses_branch" ON "his"."pharmacy_warehouses" ("branch_id")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."pharmacy_batches" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "warehouse_id" uuid NOT NULL REFERENCES "his"."pharmacy_warehouses"("id") ON DELETE CASCADE,
        "medication_id" uuid NOT NULL,
        "batch_number" varchar(80) NOT NULL,
        "expiry_date" date NOT NULL,
        "unit_cost" numeric(14,2) NOT NULL DEFAULT 0,
        "selling_price" numeric(14,2) NOT NULL DEFAULT 0,
        "quantity_on_hand" integer NOT NULL DEFAULT 0,
        "min_stock_level" integer NOT NULL DEFAULT 10,
        "supplier_name" varchar(200) NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_pharmacy_batch" UNIQUE ("warehouse_id", "medication_id", "batch_number")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pharmacy_batches_med_exp" ON "his"."pharmacy_batches" ("medication_id", "expiry_date")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."pharmacy_movements" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "movement_code" varchar(40) NOT NULL UNIQUE,
        "warehouse_id" uuid NOT NULL REFERENCES "his"."pharmacy_warehouses"("id") ON DELETE CASCADE,
        "batch_id" uuid NOT NULL REFERENCES "his"."pharmacy_batches"("id") ON DELETE CASCADE,
        "medication_id" uuid NOT NULL,
        "type" varchar(20) NOT NULL,
        "quantity" integer NOT NULL,
        "unit_price" numeric(14,2) NOT NULL DEFAULT 0,
        "reference_type" varchar(30) NULL,
        "reference_id" uuid NULL,
        "patient_id" uuid NULL,
        "note" text NULL,
        "performed_by" uuid NOT NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."pharmacy_dispenses" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "dispense_code" varchar(40) NOT NULL UNIQUE,
        "branch_id" uuid NOT NULL,
        "warehouse_id" uuid NOT NULL REFERENCES "his"."pharmacy_warehouses"("id"),
        "prescription_id" uuid NULL,
        "visit_id" uuid NULL,
        "patient_id" uuid NOT NULL,
        "patient_name" varchar(150) NOT NULL,
        "items" jsonb NOT NULL DEFAULT '[]',
        "total_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'DISPENSED',
        "dispensed_by" uuid NULL,
        "dispensed_at" timestamp with time zone NULL,
        "note" text NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_pharmacy_dispenses_prescription" ON "his"."pharmacy_dispenses" ("prescription_id")`,
    );

    // 3. HUB CHUOI (KPI, BSC, HOA VON, LUONG 3P, CRM)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."hub_kpi_targets" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "branch_id" uuid NULL,
        "period_month" varchar(7) NOT NULL,
        "revenue_target" numeric(16,2) NOT NULL DEFAULT 0,
        "visit_target" integer NOT NULL DEFAULT 0,
        "new_household_target" integer NOT NULL DEFAULT 0,
        "fixed_cost" numeric(16,2) NOT NULL DEFAULT 0,
        "variable_cost_rate" numeric(5,2) NOT NULL DEFAULT 30,
        "created_by" uuid NOT NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_hub_kpi_branch_period" ON "his"."hub_kpi_targets" (COALESCE("branch_id", '00000000-0000-0000-0000-000000000000'::uuid), "period_month")`,
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."hub_salary_configs" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "staff_id" uuid NOT NULL UNIQUE,
        "p1_base_salary" numeric(14,2) NOT NULL DEFAULT 10000000,
        "p2_position_allowance" numeric(14,2) NOT NULL DEFAULT 2000000,
        "p3_visit_commission" numeric(14,2) NOT NULL DEFAULT 50000,
        "p3_revenue_percent" numeric(5,2) NOT NULL DEFAULT 5,
        "standard_work_days" integer NOT NULL DEFAULT 26,
        "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."hub_payrolls" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "payroll_code" varchar(40) NOT NULL UNIQUE,
        "branch_id" uuid NULL,
        "period_month" varchar(7) NOT NULL,
        "staff_id" uuid NOT NULL,
        "staff_name" varchar(150) NOT NULL,
        "role_name" varchar(60) NOT NULL,
        "worked_days" numeric(5,1) NOT NULL DEFAULT 0,
        "completed_visits" integer NOT NULL DEFAULT 0,
        "generated_revenue" numeric(16,2) NOT NULL DEFAULT 0,
        "p1_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "p2_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "p3_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "bonus_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "deduction_amount" numeric(14,2) NOT NULL DEFAULT 0,
        "total_salary" numeric(14,2) NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT "UQ_hub_payroll_staff_period" UNIQUE ("staff_id", "period_month")
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."hub_crm_campaigns" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "code" varchar(40) NOT NULL UNIQUE,
        "title" varchar(200) NOT NULL,
        "segment" varchar(40) NOT NULL,
        "channel" varchar(30) NOT NULL DEFAULT 'IN_APP_CHAT',
        "message_template" text NOT NULL,
        "target_count" integer NOT NULL DEFAULT 0,
        "sent_count" integer NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'DRAFT',
        "created_by" uuid NOT NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 4. CONG DOANH NGHIEP KHAM SUC KHOE (DN KSK)
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."corporate_clients" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "code" varchar(40) NOT NULL UNIQUE,
        "company_name" varchar(250) NOT NULL,
        "tax_code" varchar(30) NULL,
        "contact_name" varchar(150) NOT NULL,
        "contact_phone" varchar(30) NOT NULL,
        "contact_email" varchar(150) NULL,
        "address" text NULL,
        "access_token" varchar(64) NOT NULL UNIQUE,
        "is_active" boolean NOT NULL DEFAULT true,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."corporate_contracts" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "contract_code" varchar(40) NOT NULL UNIQUE,
        "corporate_id" uuid NOT NULL REFERENCES "his"."corporate_clients"("id") ON DELETE CASCADE,
        "branch_id" uuid NOT NULL,
        "title" varchar(250) NOT NULL,
        "package_name" varchar(200) NOT NULL,
        "exam_start_date" date NOT NULL,
        "exam_end_date" date NOT NULL,
        "unit_price" numeric(14,2) NOT NULL DEFAULT 0,
        "total_employees" integer NOT NULL DEFAULT 0,
        "completed_employees" integer NOT NULL DEFAULT 0,
        "status" varchar(20) NOT NULL DEFAULT 'ACTIVE',
        "notes" text NULL,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "his"."corporate_examinees" (
        "id" uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        "contract_id" uuid NOT NULL REFERENCES "his"."corporate_contracts"("id") ON DELETE CASCADE,
        "employee_code" varchar(60) NULL,
        "full_name" varchar(150) NOT NULL,
        "dob" date NULL,
        "gender" varchar(20) NULL,
        "phone" varchar(30) NULL,
        "department" varchar(150) NULL,
        "patient_id" uuid NULL,
        "exam_date" date NULL,
        "exam_status" varchar(20) NOT NULL DEFAULT 'PENDING',
        "bmi_summary" varchar(120) NULL,
        "bp_summary" varchar(60) NULL,
        "health_grade" varchar(20) NULL,
        "doctor_conclusion" text NULL,
        "recommendations" text NULL,
        "updated_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "created_at" timestamp with time zone NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_corporate_examinees_contract" ON "his"."corporate_examinees" ("contract_id", "exam_status")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."corporate_examinees"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."corporate_contracts"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."corporate_clients"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "his"."hub_crm_campaigns"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."hub_payrolls"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."hub_salary_configs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."hub_kpi_targets"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "his"."pharmacy_dispenses"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."pharmacy_movements"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."pharmacy_batches"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."pharmacy_warehouses"`);

    await queryRunner.query(`DROP TABLE IF EXISTS "his"."push_tokens"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."telehealth_sessions"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."care_messages"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "his"."care_conversations"`);
  }
}
