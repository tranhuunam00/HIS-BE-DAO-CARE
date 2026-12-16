/** Mục hồ sơ cá nhân cần phòng Nhân sự / Kiểm soát chất lượng duyệt (thiết kế trang 60–61). */
export const PROFILE_SECTION = {
  /** 02 Học hàm, học vị */
  ACADEMIC: 'ACADEMIC',
  /** 04 Chuyên khoa */
  SPECIALTY: 'SPECIALTY',
  /** 05 Chứng chỉ / giấy phép hành nghề */
  LICENSE: 'LICENSE',
  /** Mục tự cập nhật ngay (01, 03, ảnh, giới thiệu): chỉ ghi nhật ký */
  SELF: 'SELF',
} as const;
/** Các mục cần duyệt trước khi áp dụng. */
export const REVIEWED_SECTIONS = ['ACADEMIC', 'SPECIALTY', 'LICENSE'] as const;
export type ProfileSection =
  (typeof PROFILE_SECTION)[keyof typeof PROFILE_SECTION];

export const PROFILE_REQUEST_STATUS = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
  CANCELLED: 'CANCELLED',
} as const;
export type ProfileRequestStatus =
  (typeof PROFILE_REQUEST_STATUS)[keyof typeof PROFILE_REQUEST_STATUS];

/** Học hàm. */
export const ACADEMIC_TITLES = ['GS', 'PGS'] as const;
/** Học vị. */
export const DEGREES = ['CN', 'BS', 'ThS', 'TS'] as const;
/** Trình độ chuyên khoa. */
export const SPECIALTY_LEVELS = ['CKI', 'CKII', 'BSNT'] as const;

/** 12 nhóm chuyên khoa dùng chung toàn hệ thống D-CARE. */
export const SPECIALTY_GROUPS = [
  'Y học gia đình',
  'Nội khoa',
  'Nhi khoa',
  'Sản phụ khoa',
  'Tim mạch',
  'Nội tiết',
  'Thần kinh',
  'Hô hấp',
  'Tiêu hoá',
  'Cơ xương khớp',
  'Da liễu',
  'Y học cổ truyền',
] as const;

/** Chuyên khoa sâu hiển thị trên hồ sơ công khai. */
export const FOCUS_AREAS = [
  'Bệnh mạn tính không lây',
  'Chăm sóc người cao tuổi',
  'Sức khỏe trẻ em',
  'Sức khỏe phụ nữ',
  'Chăm sóc giảm nhẹ',
  'Chăm sóc tại nhà',
] as const;
export const MAX_FOCUS_AREAS = 3;

/** Giấy phép hành nghề cấp từ 01/01/2024 có thời hạn 5 năm. */
export const LICENSE_VALID_YEARS = 5;
export const LICENSE_TERM_FROM = '2024-01-01';

/** Quyền duyệt thay đổi hồ sơ (phòng Nhân sự). */
export const STAFF_WRITE_PERMISSION = 'staff:write';

export const PROFILE_MESSAGES = {
  STAFF_NOT_FOUND: 'Tài khoản chưa gắn với hồ sơ nhân viên',
  REQUEST_NOT_FOUND: 'Không tìm thấy yêu cầu thay đổi',
  REQUEST_NOT_PENDING: 'Yêu cầu đã được xử lý',
  REQUEST_NOT_OWNER: 'Chỉ người gửi được huỷ yêu cầu',
  FOCUS_LIMIT: `Chọn tối đa ${MAX_FOCUS_AREAS} chuyên khoa sâu`,
  INVALID_VALUE: 'Giá trị không hợp lệ',
  LICENSE_REQUIRED:
    'Cần nhập số giấy phép, ngày cấp, nơi cấp và phạm vi hành nghề',
  LICENSE_DUPLICATE: 'Số giấy phép đã được dùng cho nhân viên khác',
  NOTHING_CHANGED: 'Không có thay đổi nào so với thông tin hiện tại',
} as const;
