/**
 * Quyền nghiệp vụ cho luồng Tiếp đón -> Khám -> Thu ngân.
 * Thay cho việc dùng chung 'org:read' / 'org:write' (quyền cấu hình tổ chức).
 */
export const PERMISSIONS = {
  PATIENT_READ: 'patient:read',
  PATIENT_WRITE: 'patient:write',
  APPOINTMENT_READ: 'appointment:read',
  APPOINTMENT_WRITE: 'appointment:write',
  VISIT_READ: 'visit:read',
  /** Check-in, điều phối/chuyển phòng, sinh hiệu, xác nhận chờ kết quả */
  VISIT_WRITE: 'visit:write',
  /** Tiếp nhận bệnh nhân vào khám/thực hiện và kết thúc khám */
  VISIT_EXAM: 'visit:exam',
  ORDER_READ: 'order:read',
  ORDER_WRITE: 'order:write',
  PAYMENT_READ: 'payment:read',
  PAYMENT_WRITE: 'payment:write',
  ORDER_REFUND: 'order:refund',
  AUDIT_READ: 'audit:read',
  /** Xem bệnh án điện tử, tiền sử, dị ứng (bệnh nhân: chỉ hồ sơ mình, chỉ bản đã hoàn tất) */
  EMR_READ: 'emr:read',
  /** Ghi bệnh án SOAP, chẩn đoán, đơn thuốc và hoàn tất bệnh án */
  EMR_WRITE: 'emr:write',
  /** Cập nhật tiền sử và dị ứng của bệnh nhân */
  ALLERGY_WRITE: 'allergy:write',
  /** Tra cứu danh mục ICD-10 (chẩn đoán) */
  ICD10_READ: 'icd10:read',
  /** Tra cứu danh mục thuốc (kê đơn) */
  MEDICATION_READ: 'medication:read',
  /** Xem chi tiết dịch vụ kỹ thuật (chỉ định) */
  SERVICE_READ: 'service:read',
  /** Xem nội dung website (gói, thư viện, cơ sở liên kết, cấu hình) ở trang quản trị */
  WEBSITE_READ: 'website:read',
  /** Soạn nội dung website: gói, quyền lợi, thư viện, cơ sở liên kết, cấu hình, hồ sơ công khai */
  WEBSITE_WRITE: 'website:write',
  /** Xem đăng ký gói thành viên */
  MEMBERSHIP_READ: 'membership:read',
  /** Xử lý đăng ký gói (gọi tư vấn, kích hoạt, gán bác sĩ) */
  MEMBERSHIP_WRITE: 'membership:write',
  /** Xem yêu cầu hỗ trợ gửi từ website */
  SUPPORT_READ: 'support:read',
  /** Xử lý yêu cầu hỗ trợ */
  SUPPORT_WRITE: 'support:write',
} as const;

export type PermissionName = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const PERMISSION_DESCRIPTIONS: Record<PermissionName, string> = {
  [PERMISSIONS.PATIENT_READ]: 'Xem hồ sơ bệnh nhân',
  [PERMISSIONS.PATIENT_WRITE]: 'Tạo/Cập nhật hồ sơ bệnh nhân',
  [PERMISSIONS.APPOINTMENT_READ]: 'Xem lịch hẹn',
  [PERMISSIONS.APPOINTMENT_WRITE]: 'Tạo/Cập nhật lịch hẹn',
  [PERMISSIONS.VISIT_READ]: 'Xem lượt khám',
  [PERMISSIONS.VISIT_WRITE]: 'Check-in, điều phối lượt khám',
  [PERMISSIONS.VISIT_EXAM]: 'Tiếp nhận và kết thúc khám/thực hiện',
  [PERMISSIONS.ORDER_READ]: 'Xem đơn dịch vụ',
  [PERMISSIONS.ORDER_WRITE]: 'Chỉ định/Cập nhật dịch vụ',
  [PERMISSIONS.PAYMENT_READ]: 'Xem phiếu thu',
  [PERMISSIONS.PAYMENT_WRITE]: 'Thu tiền',
  [PERMISSIONS.ORDER_REFUND]: 'Hoàn tiền dịch vụ',
  [PERMISSIONS.AUDIT_READ]: 'Xem nhật ký hệ thống',
  [PERMISSIONS.EMR_READ]: 'Xem bệnh án điện tử, tiền sử, dị ứng',
  [PERMISSIONS.EMR_WRITE]: 'Ghi bệnh án, chẩn đoán, đơn thuốc',
  [PERMISSIONS.ALLERGY_WRITE]: 'Cập nhật tiền sử và dị ứng',
  [PERMISSIONS.ICD10_READ]: 'Xem danh mục ICD-10',
  [PERMISSIONS.MEDICATION_READ]: 'Xem danh mục thuốc',
  [PERMISSIONS.SERVICE_READ]: 'Xem dịch vụ kỹ thuật',
  [PERMISSIONS.WEBSITE_READ]: 'Xem nội dung website',
  [PERMISSIONS.WEBSITE_WRITE]: 'Soạn nội dung website',
  [PERMISSIONS.MEMBERSHIP_READ]: 'Xem đăng ký gói thành viên',
  [PERMISSIONS.MEMBERSHIP_WRITE]: 'Xử lý đăng ký gói thành viên',
  [PERMISSIONS.SUPPORT_READ]: 'Xem yêu cầu hỗ trợ',
  [PERMISSIONS.SUPPORT_WRITE]: 'Xử lý yêu cầu hỗ trợ',
};

/** Quyền nghiệp vụ theo vai trò (ADMIN có toàn quyền). Dùng chung cho seed và migration. */
export const ROLE_WORKFLOW_PERMISSIONS: Record<string, PermissionName[]> = {
  RECEPTION: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.PATIENT_WRITE,
    PERMISSIONS.APPOINTMENT_READ,
    PERMISSIONS.APPOINTMENT_WRITE,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.VISIT_WRITE,
    PERMISSIONS.ORDER_READ,
    PERMISSIONS.ORDER_WRITE,
    PERMISSIONS.PAYMENT_READ,
    PERMISSIONS.PAYMENT_WRITE,
    PERMISSIONS.SERVICE_READ,
    PERMISSIONS.MEMBERSHIP_READ,
    PERMISSIONS.MEMBERSHIP_WRITE,
    PERMISSIONS.SUPPORT_READ,
    PERMISSIONS.SUPPORT_WRITE,
  ],
  DOCTOR: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.APPOINTMENT_READ,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.VISIT_WRITE,
    PERMISSIONS.VISIT_EXAM,
    PERMISSIONS.ORDER_READ,
    PERMISSIONS.ORDER_WRITE,
    PERMISSIONS.EMR_READ,
    PERMISSIONS.EMR_WRITE,
    PERMISSIONS.ALLERGY_WRITE,
    PERMISSIONS.ICD10_READ,
    PERMISSIONS.MEDICATION_READ,
    PERMISSIONS.SERVICE_READ,
  ],
  NURSE: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.APPOINTMENT_READ,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.VISIT_WRITE,
    PERMISSIONS.VISIT_EXAM,
    PERMISSIONS.ORDER_READ,
    PERMISSIONS.ORDER_WRITE,
    PERMISSIONS.EMR_READ,
    PERMISSIONS.ALLERGY_WRITE,
    PERMISSIONS.ICD10_READ,
    PERMISSIONS.MEDICATION_READ,
    PERMISSIONS.SERVICE_READ,
  ],
  TECHNICIAN: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.VISIT_WRITE,
    PERMISSIONS.VISIT_EXAM,
    PERMISSIONS.ORDER_READ,
    PERMISSIONS.ORDER_WRITE,
    PERMISSIONS.EMR_READ,
  ],
  ACCOUNTANT: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.VISIT_WRITE,
    PERMISSIONS.ORDER_READ,
    PERMISSIONS.PAYMENT_READ,
    PERMISSIONS.PAYMENT_WRITE,
  ],
  /** Bệnh nhân chỉ thấy/sửa dữ liệu của chính mình (kiểm tra ở PatientAccessService). */
  PATIENT: [
    PERMISSIONS.PATIENT_READ,
    PERMISSIONS.PATIENT_WRITE,
    PERMISSIONS.APPOINTMENT_READ,
    PERMISSIONS.APPOINTMENT_WRITE,
    PERMISSIONS.VISIT_READ,
    PERMISSIONS.EMR_READ,
  ],
};

/** Quyền cũ bị thu hồi khỏi vai trò PATIENT. */
export const PATIENT_REVOKED_PERMISSIONS = ['org:read', 'org:write'] as const;

/**
 * Bộ quyền theo chi nhánh (bảng quyền ma trận) mặc định của từng vai trò nhân viên,
 * cấp tự động khi tạo chi nhánh mới. ADMIN được cấp toàn bộ ở CreateBranchUseCase.
 */
export const DEFAULT_ROLE_BRANCH_PERMISSIONS: Record<string, string[]> = {
  DOCTOR: [
    'canRegisterPatient',
    'canUpdatePatient',
    'canPerformExam',
    'canOrderServices',
    'canPrescribeMedicine',
    'canConcludeExam',
    'canApproveResult',
    'canViewClinicalReports',
  ],
  NURSE: ['canCheckIn', 'canPerformExam', 'canExecuteLaboratory'],
  TECHNICIAN: ['canPerformExam', 'canExecuteLaboratory', 'canApproveResult'],
  RECEPTION: [
    'canRegisterPatient',
    'canUpdatePatient',
    'canManageAppointment',
    'canCheckIn',
  ],
  ACCOUNTANT: ['canCollectPayment', 'canViewFinancialReports'],
};
