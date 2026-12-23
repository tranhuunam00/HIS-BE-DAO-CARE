/** Hẹn tái khám tự tạo khi hoàn tất bệnh án (mục 1.5). */
export const FOLLOW_UP_SLOT_MINUTES = 30;
/** Ngày hẹn kín lịch / chi nhánh nghỉ: thử các ngày kế tiếp tối đa ngần này ngày. */
export const FOLLOW_UP_SEARCH_DAYS = 7;

const WEEKDAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

const toMinutes = (t: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const toHHMM = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;

/** YYYY-MM-DD cộng n ngày (theo lịch, không phụ thuộc múi giờ máy). */
export function addDaysIso(isoDate: string, days: number): string {
  const d = new Date(`${isoDate.slice(0, 10)}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Chi nhánh có làm việc ngày đó không. Không khai báo ngày làm việc = làm mọi ngày. */
export function isWorkingDay(isoDate: string, workingDays: string[] | null | undefined): boolean {
  if (!workingDays || workingDays.length === 0) return true;
  const name = WEEKDAY_NAMES[new Date(`${isoDate.slice(0, 10)}T00:00:00Z`).getUTCDay()];
  return workingDays.some((d) => d.trim().toLowerCase() === name.toLowerCase());
}

/**
 * Khung 30 phút trống đầu tiên trong giờ mở cửa, không trùng các khung bận của bác sĩ.
 * notBefore: với ngày hôm nay, không chọn giờ đã qua. null = cả ngày đã kín.
 */
export function pickFollowUpSlot(
  openTime: string,
  closeTime: string,
  busy: Array<{ startTime: string; endTime: string }>,
  notBefore: string | null = null,
): { startTime: string; endTime: string } | null {
  const open = toMinutes(openTime);
  const close = toMinutes(closeTime);
  if (open === null || close === null || close <= open) return null;
  const floor = notBefore ? toMinutes(notBefore) ?? open : open;
  const ranges = busy
    .map((b) => [toMinutes(b.startTime), toMinutes(b.endTime)] as const)
    .filter((r): r is readonly [number, number] => r[0] !== null && r[1] !== null);
  for (let start = open; start + FOLLOW_UP_SLOT_MINUTES <= close; start += FOLLOW_UP_SLOT_MINUTES) {
    if (start < floor) continue;
    const end = start + FOLLOW_UP_SLOT_MINUTES;
    if (ranges.some(([s, e]) => start < e && s < end)) continue;
    return { startTime: toHHMM(start), endTime: toHHMM(end) };
  }
  return null;
}

/** Ghi chú lịch tái khám để lễ tân biết nguồn gốc. */
export function followUpAppointmentNote(visitCode: string | null, followUpNote: string | null): string {
  const source = visitCode ? `Tái khám theo hẹn của bác sĩ (lượt khám ${visitCode})` : 'Tái khám theo hẹn của bác sĩ';
  return followUpNote?.trim() ? `${source}: ${followUpNote.trim()}` : source;
}
