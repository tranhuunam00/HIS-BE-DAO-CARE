/**
 * Module Care (Gói B · D-CARE): hộ gia đình, chỉ số tại nhà, cảnh báo, chuyển tuyến,
 * tiêm chủng, kết quả tự sàng lọc, nhắc uống thuốc. Dùng chung cho app bệnh nhân và D-CARE Pro.
 */

export const HOUSEHOLD_RELATION = {
  OWNER: 'OWNER',
  SPOUSE: 'SPOUSE',
  PARENT: 'PARENT',
  CHILD: 'CHILD',
  GRANDPARENT: 'GRANDPARENT',
  GRANDCHILD: 'GRANDCHILD',
  SIBLING: 'SIBLING',
  CHILD_IN_LAW: 'CHILD_IN_LAW',
  OTHER: 'OTHER',
} as const;
export type HouseholdRelation =
  (typeof HOUSEHOLD_RELATION)[keyof typeof HOUSEHOLD_RELATION];

export const HOUSEHOLD_ACCESS = { FULL: 'FULL', VIEW: 'VIEW' } as const;
export type HouseholdAccess =
  (typeof HOUSEHOLD_ACCESS)[keyof typeof HOUSEHOLD_ACCESS];

export const VITAL_TYPE = {
  BLOOD_PRESSURE: 'BLOOD_PRESSURE',
  GLUCOSE: 'GLUCOSE',
  PULSE: 'PULSE',
  SPO2: 'SPO2',
  WEIGHT: 'WEIGHT',
} as const;
export type VitalType = (typeof VITAL_TYPE)[keyof typeof VITAL_TYPE];

export const VITAL_SOURCE = {
  APP: 'APP',
  DEVICE: 'DEVICE',
  CLINIC: 'CLINIC',
} as const;
export type VitalSource = (typeof VITAL_SOURCE)[keyof typeof VITAL_SOURCE];

export const VITAL_UNIT: Record<VitalType, string> = {
  BLOOD_PRESSURE: 'mmHg',
  GLUCOSE: 'mmol/L',
  PULSE: 'lần/phút',
  SPO2: '%',
  WEIGHT: 'kg',
};

/** Ngưỡng mặc định khi bác sĩ gia đình chưa đặt ngưỡng cá nhân. */
export const DEFAULT_THRESHOLDS = {
  BP_SYSTOLIC: 140,
  BP_DIASTOLIC: 90,
  /** Đường huyết bất kỳ (mmol/L) */
  GLUCOSE: 11.1,
  PULSE_LOW: 50,
  PULSE_HIGH: 120,
  SPO2_LOW: 94,
} as const;

/** Số lần vượt ngưỡng liên tiếp để phát cảnh báo đỏ. */
export const CONSECUTIVE_ABNORMAL_FOR_RED = 2;

export const RISK_TIER = {
  RED: 'RED',
  YELLOW: 'YELLOW',
  GREEN: 'GREEN',
} as const;
export type RiskTier = (typeof RISK_TIER)[keyof typeof RISK_TIER];

export const ALERT_KIND = {
  VITAL_THRESHOLD: 'VITAL_THRESHOLD',
  DISCHARGE: 'DISCHARGE',
  OVERDUE_FOLLOW_UP: 'OVERDUE_FOLLOW_UP',
  VACCINE_OVERDUE: 'VACCINE_OVERDUE',
} as const;
export type AlertKind = (typeof ALERT_KIND)[keyof typeof ALERT_KIND];

export const ALERT_STATUS = {
  OPEN: 'OPEN',
  CALLED: 'CALLED',
  RESOLVED: 'RESOLVED',
} as const;
export type AlertStatus = (typeof ALERT_STATUS)[keyof typeof ALERT_STATUS];

/** SLA gọi lại cảnh báo đỏ (phút). */
export const RED_ALERT_SLA_MINUTES = 15;
/** Mạn tính quá hạn tái khám quá số ngày này → Vàng. */
export const OVERDUE_FOLLOW_UP_DAYS = 15;
/** Mới ra viện trong số ngày này → nhóm "Mới ra viện". */
export const RECENT_DISCHARGE_DAYS = 30;

export const REFERRAL_STATUS = {
  SENT: 'SENT',
  VIEWED: 'VIEWED',
  COUNTER_REFERRED: 'COUNTER_REFERRED',
  REVIEWED: 'REVIEWED',
  CANCELLED: 'CANCELLED',
} as const;
export type ReferralStatus =
  (typeof REFERRAL_STATUS)[keyof typeof REFERRAL_STATUS];

export const REFERRAL_PRIORITY = {
  ROUTINE: 'ROUTINE',
  PRIORITY: 'PRIORITY',
  URGENT: 'URGENT',
} as const;
export type ReferralPriority =
  (typeof REFERRAL_PRIORITY)[keyof typeof REFERRAL_PRIORITY];

export const COUNTER_SOURCE = {
  PARTNER: 'PARTNER',
  PATIENT: 'PATIENT',
} as const;
export type CounterSource =
  (typeof COUNTER_SOURCE)[keyof typeof COUNTER_SOURCE];

/** Liên kết cổng bác sĩ đối tác tự hết hạn sau 72 giờ. */
export const REFERRAL_LINK_TTL_HOURS = 72;
export const REFERRAL_OTP_LENGTH = 6;
export const REFERRAL_CODE_PREFIX = 'CT';
/** Mục tiêu tỷ lệ hoàn tất vòng chuyển tuyến. */
export const REFERRAL_COMPLETION_TARGET = 85;

export const VACCINATION_SOURCE = {
  CLINIC: 'CLINIC',
  SELF_DECLARED: 'SELF_DECLARED',
} as const;
export type VaccinationSource =
  (typeof VACCINATION_SOURCE)[keyof typeof VACCINATION_SOURCE];

export const SCREENING_LEVEL = {
  LOW: 'LOW',
  MEDIUM: 'MEDIUM',
  HIGH: 'HIGH',
} as const;
export type ScreeningLevel =
  (typeof SCREENING_LEVEL)[keyof typeof SCREENING_LEVEL];

export const INTAKE_SLOT = {
  MORNING: 'MORNING',
  NOON: 'NOON',
  EVENING: 'EVENING',
  NIGHT: 'NIGHT',
} as const;
export type IntakeSlot = (typeof INTAKE_SLOT)[keyof typeof INTAKE_SLOT];

/** Chỉ số chất lượng: mục tiêu hiển thị trên Bảng điều khiển hộ. */
export const QUALITY_TARGETS = {
  COCI: 75,
  REFERRAL_COMPLETION: 85,
  PREVENTION: 80,
} as const;
/** Cửa sổ tính chỉ số chất lượng (ngày). */
export const QUALITY_WINDOW_DAYS = { COCI: 90, PREVENTION: 14 } as const;

export const CARE_MESSAGES = {
  HOUSEHOLD_NOT_FOUND: 'Không tìm thấy hộ gia đình',
  DOCTOR_FULL: 'Bác sĩ đã nhận đủ số hộ theo định mức hoặc đang tạm ngưng nhận hộ mới – vui lòng chọn bác sĩ khác',
  MEMBER_EXISTS: 'Người này đã thuộc một hộ gia đình',
  MEMBER_NOT_FOUND: 'Không tìm thấy thành viên',
  OWNER_REQUIRED: 'Chỉ chủ hộ (toàn quyền) được thay đổi thành viên',
  CANNOT_REMOVE_OWNER: 'Không thể xoá chủ hộ khỏi hộ gia đình',
  VITAL_VALUE_REQUIRED: 'Thiếu giá trị chỉ số',
  ALERT_NOT_FOUND: 'Không tìm thấy cảnh báo',
  REFERRAL_NOT_FOUND: 'Không tìm thấy phiếu chuyển tuyến',
  REFERRAL_LINK_EXPIRED: 'Liên kết chuyển tuyến đã hết hạn',
  REFERRAL_OTP_INVALID: 'Mã OTP không đúng',
  REFERRAL_CLOSED: 'Phiếu chuyển tuyến đã khép vòng',
  REFERRAL_NOT_COUNTERED: 'Phiếu chưa có kết quả hồi chuyển để rà soát',
  VACCINATION_NOT_FOUND: 'Không tìm thấy mũi tiêm',
  VACCINATION_CLINIC_LOCKED: 'Mũi tiêm do phòng khám ghi nhận, không thể xoá',
} as const;
