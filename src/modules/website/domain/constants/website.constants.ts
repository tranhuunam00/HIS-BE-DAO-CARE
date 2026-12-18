/**
 * Hằng số module Website (nội dung công khai D-CARE: gói thành viên, thư viện, hỗ trợ, cơ sở liên kết).
 */

/** Loại nội dung trong bảng health_contents. */
export const CONTENT_KIND = {
  /** Bài viết tham khảo (Thư viện · 01) */
  ARTICLE: 'ARTICLE',
  /** Cẩm nang theo mùa (Thư viện · 02) */
  SEASON: 'SEASON',
  /** Infographic chăm sóc tại nhà (Thư viện · 03) */
  INFOGRAPHIC: 'INFOGRAPHIC',
  /** Câu hỏi thường gặp (Trung tâm hỗ trợ) */
  FAQ: 'FAQ',
  /** Hướng dẫn sử dụng dịch vụ HD-01..HD-03 */
  GUIDE: 'GUIDE',
  /** Chính sách bảo mật / thanh toán / hoàn tiền */
  POLICY: 'POLICY',
  /** Quy trình kiểm soát chất lượng */
  QUALITY_PROCESS: 'QUALITY_PROCESS',
  /** Nhóm dịch vụ (Dịch vụ toàn diện ở trang Gói dịch vụ) */
  SERVICE_LINE: 'SERVICE_LINE',
} as const;
export type ContentKind = (typeof CONTENT_KIND)[keyof typeof CONTENT_KIND];

/** Trạng thái đăng ký gói thành viên. ACTIVE = hộ đang được bác sĩ phụ trách. */
export const REGISTRATION_STATUS = {
  NEW: 'NEW',
  CONTACTED: 'CONTACTED',
  ACTIVE: 'ACTIVE',
  CANCELLED: 'CANCELLED',
} as const;
export type RegistrationStatus =
  (typeof REGISTRATION_STATUS)[keyof typeof REGISTRATION_STATUS];

/** Phương thức thanh toán chọn khi đăng ký gói thành viên trên Website / App. */
export const REGISTRATION_PAYMENT_METHOD = {
  VNPAY: 'VNPAY',
  MOMO: 'MOMO',
  CARD: 'CARD',
  COUNTER: 'COUNTER',
} as const;
export type RegistrationPaymentMethod =
  (typeof REGISTRATION_PAYMENT_METHOD)[keyof typeof REGISTRATION_PAYMENT_METHOD];

/** Trạng thái yêu cầu hỗ trợ. */
export const SUPPORT_STATUS = {
  NEW: 'NEW',
  IN_PROGRESS: 'IN_PROGRESS',
  RESOLVED: 'RESOLVED',
} as const;
export type SupportStatus =
  (typeof SUPPORT_STATUS)[keyof typeof SUPPORT_STATUS];

/** Chủ đề yêu cầu hỗ trợ (form Trung tâm hỗ trợ, Đăng ký hợp tác, Tuyển dụng). */
export const SUPPORT_TOPIC = {
  BOOKING: 'BOOKING',
  PAYMENT: 'PAYMENT',
  INSURANCE: 'INSURANCE',
  RESULT: 'RESULT',
  MEMBERSHIP: 'MEMBERSHIP',
  PARTNERSHIP: 'PARTNERSHIP',
  RECRUITMENT: 'RECRUITMENT',
  OTHER: 'OTHER',
} as const;
export type SupportTopic = (typeof SUPPORT_TOPIC)[keyof typeof SUPPORT_TOPIC];

/** Loại cơ sở liên kết (Danh bạ tại địa phương). */
export const PARTNER_TYPE = {
  SPECIALIST: 'SPECIALIST',
  HOSPITAL: 'HOSPITAL',
  CLINIC: 'CLINIC',
  PHARMACY: 'PHARMACY',
} as const;
export type PartnerType = (typeof PARTNER_TYPE)[keyof typeof PARTNER_TYPE];

/** Vùng miền của chi nhánh (bảng chi nhánh theo vùng). */
export const BRANCH_REGION = {
  NORTH: 'NORTH',
  CENTRAL: 'CENTRAL',
  SOUTH: 'SOUTH',
} as const;
export type BranchRegion = (typeof BRANCH_REGION)[keyof typeof BRANCH_REGION];

/** Khóa cấu hình website (bảng site_settings, giá trị jsonb). */
export const SITE_SETTING_KEY = {
  CONTACT: 'contact',
  ABOUT: 'about',
  HISTORY: 'history',
  LEADERS: 'leaders',
  LEGAL: 'legal',
} as const;
export type SiteSettingKey =
  (typeof SITE_SETTING_KEY)[keyof typeof SITE_SETTING_KEY];

/** Trạng thái tiếp nhận của chi nhánh tính theo thời gian thực. */
export const BRANCH_LIVE_STATUS = {
  OPEN: 'OPEN',
  BUSY: 'BUSY',
  CLOSED: 'CLOSED',
} as const;
export type BranchLiveStatus =
  (typeof BRANCH_LIVE_STATUS)[keyof typeof BRANCH_LIVE_STATUS];

/** Độ dài một khung giờ khám (phút), khớp luồng đặt lịch website. */
export const WEBSITE_SLOT_MINUTES = 30;

/** Số người đang chờ tại chi nhánh từ mức này trở lên thì báo "Đông". */
export const BRANCH_BUSY_WAITING_THRESHOLD = 5;

/** Thời gian phục vụ ước tính cho mỗi người đang chờ (phút), để báo "chờ ~N phút". */
export const ESTIMATED_MINUTES_PER_WAITING_PATIENT = 4;

/** Bệnh nhân "gắn bó" với bác sĩ khi có từ chừng này lượt khám hoàn tất trở lên. */
export const LOYAL_PATIENT_MIN_VISITS = 2;

/** Tiền tố mã đăng ký gói (DK + yymmdd + -) và yêu cầu hỗ trợ (HT + yymmdd + -). */
export const WEBSITE_CODE_PREFIX = {
  REGISTRATION: 'DK',
  SUPPORT: 'HT',
} as const;

/** Thứ trong tuần theo định dạng lưu ở staff_schedule_templates.day_of_week. */
export const WEEK_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
] as const;

/** Số thành viên tối đa mỗi lượt đăng ký gói (chặn nhập sai). */
export const MAX_MEMBERS_PER_REGISTRATION = 20;

export const WEBSITE_MESSAGES = {
  PACKAGE_NOT_FOUND: 'Không tìm thấy gói thành viên',
  PACKAGE_INACTIVE: 'Gói thành viên đã ngừng nhận đăng ký',
  PACKAGE_CODE_TAKEN: 'Mã gói đã tồn tại',
  MEMBERS_EXCEED_PACKAGE: 'Số thành viên vượt quá số hồ sơ tối đa của gói',
  BENEFIT_NOT_FOUND: 'Không tìm thấy quyền lợi',
  CONTENT_NOT_FOUND: 'Không tìm thấy nội dung',
  CONTENT_SLUG_TAKEN: 'Đường dẫn (slug) đã được dùng cho nội dung khác',
  PARTNER_NOT_FOUND: 'Không tìm thấy cơ sở liên kết',
  REGISTRATION_NOT_FOUND: 'Không tìm thấy đăng ký gói',
  SUPPORT_NOT_FOUND: 'Không tìm thấy yêu cầu hỗ trợ',
  DOCTOR_NOT_FOUND: 'Không tìm thấy bác sĩ',
  DOCTOR_NOT_ACCEPTING:
    'Bác sĩ đã đủ danh sách hộ gia đình, vui lòng chọn bác sĩ khác',
  BRANCH_NOT_FOUND: 'Không tìm thấy chi nhánh',
  STAFF_NOT_FOUND: 'Không tìm thấy nhân viên',
  SETTING_KEY_INVALID: 'Khóa cấu hình không hợp lệ',
} as const;
