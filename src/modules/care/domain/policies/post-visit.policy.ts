/** Theo dõi sau khám (mục 2.6): nhắc uống thuốc theo giờ, gọi hỏi thăm 48h, khảo sát hài lòng. */

export const FOLLOW_UP_CALL_STATUS = {
  PENDING: 'PENDING',
  DONE: 'DONE',
  NO_ANSWER: 'NO_ANSWER',
  SKIPPED: 'SKIPPED',
} as const;
export type FollowUpCallStatus = (typeof FOLLOW_UP_CALL_STATUS)[keyof typeof FOLLOW_UP_CALL_STATUS];
export const FOLLOW_UP_CALL_STATUSES: readonly FollowUpCallStatus[] = Object.values(FOLLOW_UP_CALL_STATUS);

/** Gọi hỏi thăm sau khi lượt khám kết thúc ngần này giờ */
export const FOLLOW_UP_CALL_DELAY_HOURS = 48;
/** Chỉ tạo việc gọi cho lượt khám kết thúc trong ngần này ngày gần nhất (tránh dồn việc cũ) */
export const FOLLOW_UP_CALL_LOOKBACK_DAYS = 3;
/** Tác vụ nền chạy mỗi ngần này phút */
export const POST_VISIT_JOB_INTERVAL_MS = 5 * 60 * 1000;
/** Nhắc uống thuốc trong cửa sổ này (phút) kể từ giờ của buổi uống */
export const MED_REMINDER_WINDOW_MINUTES = 60;

/** Giờ của từng buổi uống – trùng app (lib/health.js DOSE_TIMES) và slot của medication_intakes */
export const DOSE_SLOTS = [
  { slot: 'MORNING', time: '08:00', re: /sáng/i, label: 'sáng' },
  { slot: 'NOON', time: '12:00', re: /trưa/i, label: 'trưa' },
  { slot: 'EVENING', time: '17:00', re: /chiều/i, label: 'chiều' },
  { slot: 'NIGHT', time: '20:00', re: /tối/i, label: 'tối' },
] as const;
export type DoseSlot = (typeof DOSE_SLOTS)[number]['slot'];

const toMinutes = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

/** Buổi uống đang đến giờ nhắc (giờ phòng khám HH:mm), hoặc null. */
export function slotDueAt(clinicTime: string): (typeof DOSE_SLOTS)[number] | null {
  const now = toMinutes(clinicTime);
  return DOSE_SLOTS.find((s) => now >= toMinutes(s.time) && now < toMinutes(s.time) + MED_REMINDER_WINDOW_MINUTES) ?? null;
}

export interface PrescribedItem {
  name: string;
  instruction: string | null;
  days: number | null;
}

/**
 * Thuốc cần uống ở 1 buổi trong ngày (cùng quy tắc với app):
 * buổi đọc từ lời dặn (sáng/trưa/chiều/tối, không ghi = sáng), hết hạn sau "days" ngày kể từ ngày kê.
 */
export function medicationsForSlot(
  items: PrescribedItem[],
  prescribedDate: string,
  doseDate: string,
  slot: DoseSlot,
): string[] {
  const dayIndex = Math.round(
    (Date.parse(`${doseDate}T00:00:00Z`) - Date.parse(`${prescribedDate.slice(0, 10)}T00:00:00Z`)) / 86_400_000,
  );
  if (dayIndex < 0) return [];
  return items
    .filter((item) => {
      const daysInText = /(\d+)\s*ngày/i.exec(item.instruction ?? '');
      const days = item.days ?? (daysInText ? Number(daysInText[1]) : null);
      if (days != null && dayIndex >= days) return false;
      const slots = DOSE_SLOTS.filter((s) => s.re.test(item.instruction ?? '')).map((s) => s.slot);
      return (slots.length ? slots : ['MORNING']).includes(slot);
    })
    .map((item) => item.name);
}

/** Câu nhắc uống thuốc gửi người bệnh */
export function medicationReminderText(slotLabel: string, names: string[]): { title: string; body: string } {
  const shown = names.slice(0, 3).join(', ');
  const more = names.length > 3 ? ` và ${names.length - 3} thuốc khác` : '';
  return { title: `Đến giờ uống thuốc buổi ${slotLabel}`, body: `${shown}${more}. Bấm "Đã uống" trên app sau khi uống.` };
}

/** Hạn gọi hỏi thăm = thời điểm kết thúc lượt khám + 48 giờ */
export function followUpCallDueAt(visitEndedAt: Date): Date {
  return new Date(visitEndedAt.getTime() + FOLLOW_UP_CALL_DELAY_HOURS * 3_600_000);
}
