import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Bù bộ quyền theo chi nhánh mặc định cho các vai trò nhân viên ở mọi chi nhánh chưa được cấu hình.
 * Trước đây chi nhánh mới chỉ được cấp quyền cho ADMIN => bác sĩ, lễ tân... chỉ thấy màn điểm danh.
 * Chỉ thêm dòng còn thiếu (vai trò chưa có dòng quyền tại chi nhánh), không sửa cấu hình đã có.
 * Giá trị được đóng băng tại thời điểm viết migration (không import hằng số runtime).
 */
const ROLE_BRANCH_COLUMNS: Record<string, string[]> = {
  DOCTOR: [
    'can_register_patient', 'can_update_patient', 'can_perform_exam', 'can_order_services',
    'can_prescribe_medicine', 'can_conclude_exam', 'can_approve_result', 'can_view_clinical_reports',
  ],
  NURSE: ['can_check_in', 'can_perform_exam', 'can_execute_laboratory'],
  TECHNICIAN: ['can_perform_exam', 'can_execute_laboratory', 'can_approve_result'],
  RECEPTION: ['can_register_patient', 'can_update_patient', 'can_manage_appointment', 'can_check_in'],
  ACCOUNTANT: ['can_collect_payment', 'can_view_financial_reports'],
};

const SCOPED_PERMISSIONS_TABLE = '"his"."scoped_permissions"';

export class BackfillDefaultRoleBranchPermissions1783800000000 implements MigrationInterface {
  name = 'BackfillDefaultRoleBranchPermissions1783800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    for (const [roleName, columns] of Object.entries(ROLE_BRANCH_COLUMNS)) {
      const columnList = columns.map((column) => `"${column}"`).join(', ');
      const trueList = columns.map(() => 'true').join(', ');
      await queryRunner.query(
        `INSERT INTO ${SCOPED_PERMISSIONS_TABLE} ("role_id", "branch_id", ${columnList})
         SELECT r.id, b.id, ${trueList}
         FROM "his"."roles" r CROSS JOIN "his"."branches" b
         WHERE r.name = $1
           AND NOT EXISTS (
             SELECT 1 FROM ${SCOPED_PERMISSIONS_TABLE} sp WHERE sp.role_id = r.id AND sp.branch_id = b.id
           )`,
        [roleName],
      );
    }
  }

  public async down(): Promise<void> {
    // Không xóa: sau khi chạy, quản trị viên có thể đã chỉnh các dòng quyền này trên giao diện.
  }
}
