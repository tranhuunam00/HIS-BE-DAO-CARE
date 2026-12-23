/** Mục 3.1 – khám & dịch vụ tại nhà. */

/** Dịch vụ tại nhà ↔ quy trình chuẩn (SOP) trong CMS: checklist lấy từ các bước của SOP */
export const HOME_SERVICE = {
  HOME_EXAM: { label: 'Khám tại nhà', sop: 'SOP-KCB-02' },
  BLOOD_DRAW: { label: 'Lấy máu xét nghiệm tại nhà', sop: 'SOP-DV-01' },
  ULTRASOUND: { label: 'Siêu âm tại nhà', sop: 'SOP-DV-02' },
  DRESSING_SUTURE: { label: 'Thay băng, cắt chỉ tại nhà', sop: 'SOP-DV-03' },
  WOUND_CARE: { label: 'Chăm sóc vết thương tại nhà', sop: 'SOP-DV-04' },
  REHAB: { label: 'Tập phục hồi chức năng tại nhà', sop: 'SOP-DV-05' },
} as const;
export type HomeServiceType = keyof typeof HOME_SERVICE;
export const HOME_SERVICE_TYPES = Object.keys(HOME_SERVICE) as HomeServiceType[];

export const HOME_VISIT_STATUS = {
  /** Mới tiếp nhận, chờ điều phối phân công */
  NEW: 'NEW',
  /** Đã phân công đội + giờ đến */
  SCHEDULED: 'SCHEDULED',
  ON_THE_WAY: 'ON_THE_WAY',
  ARRIVED: 'ARRIVED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
  /** Sàng lọc có dấu hiệu cấp cứu → hướng dẫn gọi 115, không xếp lịch */
  EMERGENCY_115: 'EMERGENCY_115',
} as const;
export type HomeVisitStatus = (typeof HOME_VISIT_STATUS)[keyof typeof HOME_VISIT_STATUS];
export const HOME_VISIT_STATUSES = Object.values(HOME_VISIT_STATUS);

/** Dấu hiệu cấp cứu: có 1 dấu hiệu là không nhận khám tại nhà, hướng dẫn gọi 115 */
export const EMERGENCY_RED_FLAGS = [
  { code: 'CHEST_PAIN', label: 'Đau thắt ngực, đau ngực lan ra tay/hàm' },
  { code: 'BREATHING', label: 'Khó thở, thở rít, tím môi' },
  { code: 'STROKE', label: 'Méo miệng, nói khó, yếu/liệt tay chân đột ngột' },
  { code: 'UNCONSCIOUS', label: 'Lơ mơ, ngất, không gọi được' },
  { code: 'SEIZURE', label: 'Co giật' },
  { code: 'BLEEDING', label: 'Chảy máu nhiều không cầm được' },
  { code: 'INJURY', label: 'Chấn thương nặng, nghi gãy xương, tai nạn' },
  { code: 'INFANT_FEVER', label: 'Trẻ dưới 3 tháng tuổi sốt' },
  { code: 'POISONING', label: 'Ngộ độc, uống nhầm thuốc/hóa chất' },
] as const;
export const EMERGENCY_PHONE = '115';

/** Chuyển trạng thái hợp lệ của một chuyến đi */
export const HOME_VISIT_TRANSITIONS: Record<HomeVisitStatus, HomeVisitStatus[]> = {
  NEW: ['SCHEDULED', 'CANCELLED'],
  SCHEDULED: ['ON_THE_WAY', 'CANCELLED', 'SCHEDULED'],
  ON_THE_WAY: ['ARRIVED', 'CANCELLED'],
  ARRIVED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
  EMERGENCY_115: [],
};

export const CARE_PLAN_STATUS = { ACTIVE: 'ACTIVE', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' } as const;
export const CARE_PLAN_LIMITS = { MAX_SESSIONS: 60, MAX_INTERVAL_DAYS: 60 } as const;

export const HOME_VISIT_CODE_PREFIX = 'TN';

/** Thông báo gửi người bệnh khi chuyến đi đổi trạng thái */
export const HOME_VISIT_NOTIFICATION_TYPE = 'HOME_VISIT';

export const HOME_VISIT_MESSAGES = {
  NOT_FOUND: 'Không tìm thấy yêu cầu tại nhà',
  CARE_PLAN_NOT_FOUND: 'Không tìm thấy kế hoạch chăm sóc',
  INVALID_TRANSITION: 'Không thể chuyển sang trạng thái này',
  CHECKLIST_INCOMPLETE: 'Còn bước trong checklist chưa hoàn thành',
  CHECKLIST_INDEX: 'Bước checklist không tồn tại',
  CANCEL_REASON_REQUIRED: 'Vui lòng nhập lý do hủy',
  LEAD_REQUIRED: 'Cần chọn người phụ trách chuyến đi',
  STAFF_NOT_FOUND: 'Nhân viên không tồn tại hoặc không thuộc chi nhánh',
  INVALID_FLAG: 'Dấu hiệu cấp cứu không hợp lệ',
  PAST_DATE: 'Ngày hẹn đã qua',
  EMERGENCY: 'Có dấu hiệu cấp cứu: gọi 115 ngay hoặc đến cơ sở y tế gần nhất. Yêu cầu khám tại nhà không được xếp lịch.',
  NOT_TEAM_MEMBER: 'Chỉ đội được phân công mới cập nhật chuyến đi',
} as const;
