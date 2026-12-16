import {
  BRANCH_BUSY_WAITING_THRESHOLD,
  BRANCH_LIVE_STATUS,
  ESTIMATED_MINUTES_PER_WAITING_PATIENT,
  LOYAL_PATIENT_MIN_VISITS,
  WEBSITE_SLOT_MINUTES,
  type BranchLiveStatus,
} from '../constants/website.constants';

const MINUTES_PER_HOUR = 60;
const PERCENT = 100;

/** "HH:mm" → số phút trong ngày; null nếu sai định dạng. */
export function toMinutes(hhmm: string | null | undefined): number | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(hhmm ?? '');
  if (!m) return null;
  return Number(m[1]) * MINUTES_PER_HOUR + Number(m[2]);
}

export function toHHMM(minutes: number): string {
  const h = Math.floor(minutes / MINUTES_PER_HOUR);
  const m = minutes % MINUTES_PER_HOUR;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Các khung giờ bắt đầu còn lại trong ngày (bắt đầu sau `now`, kết thúc trước giờ đóng cửa). */
export function remainingSlots(
  openTime: string,
  closeTime: string,
  now: string,
  slotMinutes = WEBSITE_SLOT_MINUTES,
): string[] {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  const current = toMinutes(now) ?? 0;
  if (open == null || close == null) return [];
  const out: string[] = [];
  for (
    let t = Math.ceil(open / slotMinutes) * slotMinutes;
    t + slotMinutes <= close;
    t += slotMinutes
  ) {
    if (t > current) out.push(toHHMM(t));
  }
  return out;
}

/**
 * Số khung còn nhận đặt: mỗi khung nhận tối đa `doctorCount` lịch (ít nhất 1, vì lịch "bác sĩ bất kỳ"
 * vẫn được lễ tân xếp). bookedByStart: số lịch đang hoạt động theo giờ bắt đầu.
 */
export function countFreeSlots(
  slots: string[],
  bookedByStart: Record<string, number>,
  doctorCount: number,
): number {
  const capacity = Math.max(1, doctorCount);
  return slots.filter((s) => (bookedByStart[s] ?? 0) < capacity).length;
}

export function isOpenAt(
  openTime: string,
  closeTime: string,
  now: string,
): boolean {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  const current = toMinutes(now);
  return (
    open != null &&
    close != null &&
    current != null &&
    current >= open &&
    current < close
  );
}

/** Trạng thái tiếp nhận theo thời gian thực và thời gian chờ ước tính (phút). */
export function branchLiveStatus(
  isOpenNow: boolean,
  waitingCount: number,
): { status: BranchLiveStatus; estimatedWaitMinutes: number } {
  if (!isOpenNow)
    return { status: BRANCH_LIVE_STATUS.CLOSED, estimatedWaitMinutes: 0 };
  const estimatedWaitMinutes =
    waitingCount * ESTIMATED_MINUTES_PER_WAITING_PATIENT;
  return {
    status:
      waitingCount >= BRANCH_BUSY_WAITING_THRESHOLD
        ? BRANCH_LIVE_STATUS.BUSY
        : BRANCH_LIVE_STATUS.OPEN,
    estimatedWaitMinutes,
  };
}

export function yearsOfExperience(
  practiceSinceYear: number | null | undefined,
  currentYear: number,
): number | null {
  if (!practiceSinceYear || practiceSinceYear > currentYear) return null;
  return currentYear - practiceSinceYear;
}

/** % bệnh nhân có từ LOYAL_PATIENT_MIN_VISITS lượt khám hoàn tất trở lên với bác sĩ. null khi chưa có bệnh nhân. */
export function retentionPercent(
  visitCountsPerPatient: number[],
): number | null {
  if (visitCountsPerPatient.length === 0) return null;
  const loyal = visitCountsPerPatient.filter(
    (n) => n >= LOYAL_PATIENT_MIN_VISITS,
  ).length;
  return Math.round((loyal / visitCountsPerPatient.length) * PERCENT);
}

/** Bác sĩ còn nhận hộ mới: đang bật nhận và chưa chạm sức chứa (nếu có khai sức chứa). */
export function acceptsNewFamilies(
  isAccepting: boolean,
  capacity: number | null | undefined,
  activeHouseholds: number,
): boolean {
  if (!isAccepting) return false;
  return capacity == null || activeHouseholds < capacity;
}

/** Giá năm cho số thành viên: giá cơ bản + phụ thu mỗi thành viên vượt số cơ bản. null nếu gói chưa có giá. */
export function quoteAmount(
  priceAmount: number | null,
  extraMemberPrice: number | null,
  baseMembers: number,
  members: number,
): number | null {
  if (priceAmount == null) return null;
  const extra = Math.max(0, members - Math.max(1, baseMembers));
  return priceAmount + extra * (extraMemberPrice ?? 0);
}

/** Chuẩn hoá số điện thoại Việt Nam về dạng 0xxxxxxxxx; null nếu không hợp lệ. */
export function normalizeVnPhone(raw: string): string | null {
  const digits = (raw ?? '').replace(/\D/g, '').replace(/^84/, '0');
  return /^0\d{9}$/.test(digits) ? digits : null;
}
