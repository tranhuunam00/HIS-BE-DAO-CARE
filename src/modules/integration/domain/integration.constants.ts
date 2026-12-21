/**
 * Kết nối phần mềm ngoài. Hợp đồng D-RADS v1: docs/dcare/KET-NOI-DRADS.md
 */

export const INTEGRATION_SYSTEM = {
  DRADS: 'DRADS',
} as const;
export type IntegrationSystemCode =
  (typeof INTEGRATION_SYSTEM)[keyof typeof INTEGRATION_SYSTEM];

/** Loại bản ghi được ánh xạ sang mã bên ngoài. */
export const MAPPING_ENTITY = {
  SERVICE: 'SERVICE',
} as const;

/** Chức danh nhân viên được mở D-RADS (role 2 bên khác nhau; D-RADS tự ánh xạ). */
export const DRADS_ALLOWED_STAFF_TITLES = ['DOCTOR'] as const;

/** Danh mục dịch vụ được gửi sang D-RADS. */
export const DRADS_SERVICE_CATEGORY = 'IMAGING';

export const DRADS_HEADERS = {
  PARTNER_ID: 'X-Partner-Id',
  TIMESTAMP: 'X-Timestamp',
  SIGNATURE: 'X-Signature',
  EVENT_ID: 'x-drads-event-id',
} as const;

export const DRADS_PATHS = {
  READ_SESSIONS: '/api/partner/v1/read-sessions',
  CATALOG: '/api/partner/v1/catalog',
  CASE: (externalOrderId: string) =>
    `/api/partner/v1/cases/${encodeURIComponent(externalOrderId)}`,
  CANCEL: (externalOrderId: string) =>
    `/api/partner/v1/cases/${encodeURIComponent(externalOrderId)}/cancel`,
  /** Tiền tố hợp lệ của đường dẫn tải phiếu PDF D-RADS báo trong result_ready */
  CASES_PREFIX: '/api/partner/v1/cases/',
} as const;

/** Tệp đính kèm kết quả D-RADS */
export const DRADS_ATTACHMENT_KIND = { REPORT_PDF: 'REPORT_PDF' } as const;
export const DRADS_REPORT_CONTENT_TYPE = 'application/pdf';
/** Giới hạn kích thước phiếu PDF tải về (chặn tệp bất thường) */
export const DRADS_REPORT_MAX_BYTES = 20 * 1024 * 1024;
/** Thư mục trong bucket riêng tư chứa phiếu kết quả D-RADS */
export const DRADS_REPORT_STORAGE_PREFIX = 'drads-reports';

export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;
export const DRADS_REQUEST_TIMEOUT_MS = 10_000;

/** Job đồng bộ: gửi hủy còn treo + hỏi lại ca chưa có kết quả. */
export const DRADS_SYNC_INTERVAL_MS = 60_000;
export const DRADS_RECONCILE_AFTER_MS = 10 * 60 * 1000;
export const DRADS_SYNC_BATCH = 30;

/** Trạng thái ca D-RADS (mã trong hợp đồng). */
export const DRADS_CASE_STATUS = {
  NEW: 'NEW',
  CONSULTATION: 'CONSULTATION',
  IN_PROCESSING: 'IN_PROCESSING',
  READ_DONE: 'READ_DONE',
  WAIT_VERIFY: 'WAIT_VERIFY',
  VERIFIED: 'VERIFIED',
  CANCELLED: 'CANCELLED',
} as const;

/** Trạng thái coi là "đã bắt đầu đọc" -> dòng chỉ định chuyển Đang thực hiện. */
export const DRADS_STARTED_STATUSES: readonly string[] = [
  DRADS_CASE_STATUS.IN_PROCESSING,
  DRADS_CASE_STATUS.READ_DONE,
  DRADS_CASE_STATUS.WAIT_VERIFY,
  DRADS_CASE_STATUS.VERIFIED,
];

export const DRADS_FINAL_STATUSES: readonly string[] = [
  DRADS_CASE_STATUS.VERIFIED,
  DRADS_CASE_STATUS.CANCELLED,
];

export const DRADS_EVENT_TYPE = {
  STATUS_CHANGED: 'case.status_changed',
  RESULT_READY: 'case.result_ready',
  CANCELLED: 'case.cancelled',
} as const;

export const INTEGRATION_MESSAGES = {
  NOT_CONFIGURED:
    'Chưa cấu hình kết nối D-RADS (thiếu DRADS_API_URL / DRADS_PARTNER_ID / DRADS_API_SECRET)',
  DISABLED: 'Kết nối D-RADS đang tắt cho chi nhánh này',
  ONLY_DOCTOR: 'Chỉ bác sĩ mới mở được D-RADS để đọc ca',
  NO_STAFF: 'Tài khoản chưa gắn hồ sơ nhân viên',
  ITEM_NOT_FOUND: 'Không tìm thấy dòng chỉ định',
  NOT_IMAGING: 'Chỉ dịch vụ chẩn đoán hình ảnh mới đọc trên D-RADS',
  NOT_PAID: 'Dịch vụ chưa thanh toán, chưa thể đọc kết quả',
  CANCELLED: 'Dịch vụ đã hủy',
  NO_MAPPING:
    'Dịch vụ chưa được ánh xạ sang mã D-RADS (vào Cấu hình > Kết nối D-RADS)',
  UNREACHABLE:
    'Không kết nối được D-RADS, vui lòng thử lại hoặc nhập kết quả tay',
  BAD_SIGNATURE: 'Sai chữ ký D-RADS',
} as const;
