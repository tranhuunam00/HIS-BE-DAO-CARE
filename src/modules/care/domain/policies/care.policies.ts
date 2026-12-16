import {
  ALERT_STATUS,
  CONSECUTIVE_ABNORMAL_FOR_RED,
  DEFAULT_THRESHOLDS,
  OVERDUE_FOLLOW_UP_DAYS,
  RECENT_DISCHARGE_DAYS,
  REFERRAL_CODE_PREFIX,
  REFERRAL_OTP_LENGTH,
  REFERRAL_STATUS,
  RISK_TIER,
  VITAL_TYPE,
  type RiskTier,
  type VitalType,
} from '../constants/care.constants';
import type {
  CareAlert,
  HomeVital,
  HouseholdMember,
  Referral,
} from '../entities/care.models';

const MS_PER_DAY = 86_400_000;

export interface PersonalThresholds {
  bpSystolic: number;
  bpDiastolic: number;
  glucose: number;
}

export function thresholdsOf(
  member?: Pick<
    HouseholdMember,
    'bpThresholdSys' | 'bpThresholdDia' | 'glucoseThreshold'
  > | null,
): PersonalThresholds {
  return {
    bpSystolic: member?.bpThresholdSys ?? DEFAULT_THRESHOLDS.BP_SYSTOLIC,
    bpDiastolic: member?.bpThresholdDia ?? DEFAULT_THRESHOLDS.BP_DIASTOLIC,
    glucose: member?.glucoseThreshold ?? DEFAULT_THRESHOLDS.GLUCOSE,
  };
}

export interface VitalReading {
  type: VitalType;
  systolic?: number | null;
  diastolic?: number | null;
  value?: number | null;
}

/** Một lần đo có vượt ngưỡng không (ngưỡng cá nhân của BSGĐ, mặc định theo khuyến cáo). */
export function isAbnormal(
  reading: VitalReading,
  t: PersonalThresholds,
): boolean {
  switch (reading.type) {
    case VITAL_TYPE.BLOOD_PRESSURE:
      return (
        (reading.systolic ?? 0) >= t.bpSystolic ||
        (reading.diastolic ?? 0) >= t.bpDiastolic
      );
    case VITAL_TYPE.GLUCOSE:
      return (reading.value ?? 0) >= t.glucose;
    case VITAL_TYPE.PULSE: {
      const v = reading.value ?? 0;
      return (
        v > 0 &&
        (v < DEFAULT_THRESHOLDS.PULSE_LOW || v > DEFAULT_THRESHOLDS.PULSE_HIGH)
      );
    }
    case VITAL_TYPE.SPO2: {
      const v = reading.value ?? 0;
      return v > 0 && v < DEFAULT_THRESHOLDS.SPO2_LOW;
    }
    default:
      return false;
  }
}

/**
 * Số lần vượt ngưỡng liên tiếp tính từ lần đo mới nhất (cùng loại chỉ số).
 * `recent` sắp xếp mới nhất trước.
 */
export function consecutiveAbnormal(
  recent: Array<Pick<HomeVital, 'isAbnormal'>>,
): number {
  let count = 0;
  for (const v of recent) {
    if (!v.isAbnormal) break;
    count += 1;
  }
  return count;
}

export function shouldRaiseRedAlert(
  recentSameType: Array<Pick<HomeVital, 'isAbnormal'>>,
): boolean {
  return consecutiveAbnormal(recentSameType) >= CONSECUTIVE_ABNORMAL_FOR_RED;
}

export function formatReading(v: VitalReading): string {
  if (v.type === VITAL_TYPE.BLOOD_PRESSURE)
    return `Huyết áp ${v.systolic}/${v.diastolic} mmHg`;
  if (v.type === VITAL_TYPE.GLUCOSE)
    return `Đường huyết ${String(v.value).replace('.', ',')} mmol/L`;
  if (v.type === VITAL_TYPE.PULSE) return `Mạch ${v.value} lần/phút`;
  if (v.type === VITAL_TYPE.SPO2) return `SpO2 ${v.value}%`;
  return `Cân nặng ${v.value} kg`;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / MS_PER_DAY);
}

export interface MemberRiskInput {
  openAlerts: Array<Pick<CareAlert, 'level' | 'status' | 'message'>>;
  /** Lần đo gần nhất mỗi loại có vượt ngưỡng (1 lần) */
  lastReadingAbnormal: boolean;
  lastAbnormalText?: string | null;
  dischargedAt?: string | null;
  followUpDate?: string | null;
  lastVisitAt?: Date | null;
  now: Date;
}

export interface RiskAssessment {
  tier: RiskTier;
  reason: string;
  recentDischarge: boolean;
  overdueDays: number;
}

/** Phân tầng Xanh/Vàng/Đỏ của một thành viên. */
export function assessMember(input: MemberRiskInput): RiskAssessment {
  const open = input.openAlerts.filter(
    (a) => a.status !== ALERT_STATUS.RESOLVED,
  );
  const recentDischarge =
    !!input.dischargedAt &&
    daysBetween(new Date(input.dischargedAt), input.now) <=
      RECENT_DISCHARGE_DAYS;
  let overdueDays = 0;
  if (input.followUpDate) {
    const due = new Date(input.followUpDate);
    const visitedAfter =
      input.lastVisitAt && input.lastVisitAt.getTime() >= due.getTime();
    if (!visitedAfter) overdueDays = Math.max(0, daysBetween(due, input.now));
  }

  const red = open.find((a) => a.level === RISK_TIER.RED);
  if (red)
    return {
      tier: RISK_TIER.RED,
      reason: red.message,
      recentDischarge,
      overdueDays,
    };
  if (recentDischarge) {
    return {
      tier: RISK_TIER.RED,
      reason: `Mới ra viện ${formatDdMm(input.dischargedAt!)}`,
      recentDischarge,
      overdueDays,
    };
  }
  const yellow = open.find((a) => a.level === RISK_TIER.YELLOW);
  if (yellow)
    return {
      tier: RISK_TIER.YELLOW,
      reason: yellow.message,
      recentDischarge,
      overdueDays,
    };
  if (overdueDays > OVERDUE_FOLLOW_UP_DAYS) {
    return {
      tier: RISK_TIER.YELLOW,
      reason: `Quá hạn tái khám ${overdueDays} ngày`,
      recentDischarge,
      overdueDays,
    };
  }
  if (input.lastReadingAbnormal) {
    return {
      tier: RISK_TIER.YELLOW,
      reason: input.lastAbnormalText
        ? `${input.lastAbnormalText} – vượt ngưỡng 1 lần`
        : 'Vượt ngưỡng 1 lần',
      recentDischarge,
      overdueDays,
    };
  }
  return {
    tier: RISK_TIER.GREEN,
    reason: 'Ổn định / dự phòng',
    recentDischarge,
    overdueDays,
  };
}

const TIER_RANK: Record<RiskTier, number> = { RED: 2, YELLOW: 1, GREEN: 0 };

/** Hộ gia đình mang mức nguy cơ cao nhất trong các thành viên. */
export function worstTier(tiers: RiskTier[]): RiskTier {
  return tiers.reduce<RiskTier>(
    (acc, t) => (TIER_RANK[t] > TIER_RANK[acc] ? t : acc),
    RISK_TIER.GREEN,
  );
}

export function formatDdMm(date: string | Date): string {
  const d = typeof date === 'string' ? new Date(date) : date;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/** Mã phiếu CT-YYMM-NNNN. */
export function buildReferralCode(now: Date, sequence: number): string {
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${REFERRAL_CODE_PREFIX}-${yy}${mm}-${String(sequence).padStart(4, '0')}`;
}

export function generateOtp(random: () => number = Math.random): string {
  let otp = '';
  for (let i = 0; i < REFERRAL_OTP_LENGTH; i += 1)
    otp += Math.floor(random() * 10).toString();
  return otp;
}

export function isReferralLinkExpired(
  referral: Pick<Referral, 'accessExpiresAt'>,
  now: Date,
): boolean {
  return referral.accessExpiresAt.getTime() < now.getTime();
}

export function isReferralClosed(referral: Pick<Referral, 'status'>): boolean {
  return (
    referral.status === REFERRAL_STATUS.REVIEWED ||
    referral.status === REFERRAL_STATUS.CANCELLED
  );
}

/** Tỷ lệ phần trăm làm tròn; mẫu số 0 → null (chưa đủ dữ liệu). */
export function percent(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 100);
}

/**
 * Chỉ số liên tục chăm sóc (COCI, Bice–Boxerman) cho một người bệnh:
 * (Σ nᵢ² − N) / (N(N − 1)) với nᵢ là số lượt gặp bác sĩ i, N tổng lượt. N < 2 → null.
 */
export function coci(visitsPerDoctor: number[]): number | null {
  const n = visitsPerDoctor.reduce((s, x) => s + x, 0);
  if (n < 2) return null;
  const sumSq = visitsPerDoctor.reduce((s, x) => s + x * x, 0);
  return (sumSq - n) / (n * (n - 1));
}

/** Tên hiển thị nhân viên: thêm danh xưng (BS./ĐD.) nếu tên chưa có học hàm/danh xưng. */
export function staffDisplayName(
  fullName: string,
  prefix?: string | null,
): string {
  const hasPrefix = /^[\p{L}.]+\.\s/u.test(fullName);
  return prefix && !hasPrefix ? `${prefix} ${fullName}` : fullName;
}

/** Số thứ tự kế tiếp của mã phiếu, từ các mã đã có trong tháng (CT-YYMM-NNNN). */
export function nextReferralSeq(existingCodes: string[]): number {
  const max = existingCodes.reduce((m, c) => {
    const n = Number(/-(\d+)$/.exec(c)?.[1]);
    return Number.isFinite(n) && n > m ? n : m;
  }, 0);
  return max + 1;
}
