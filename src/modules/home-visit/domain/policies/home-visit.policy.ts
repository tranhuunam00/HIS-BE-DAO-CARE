import {
  EMERGENCY_RED_FLAGS,
  HOME_VISIT_STATUS,
  HOME_VISIT_TRANSITIONS,
  type HomeVisitStatus,
} from '../home-visit.constants';

export interface ChecklistItem {
  title: string;
  done: boolean;
  doneAt: string | null;
  doneBy: string | null;
}

/** Sàng lọc cấp cứu: trả về các dấu hiệu hợp lệ người bệnh đã chọn; mã lạ → null (báo lỗi). */
export function screenRedFlags(codes: string[] | undefined): { flags: string[]; emergency: boolean } | null {
  const known = new Set<string>(EMERGENCY_RED_FLAGS.map((f) => f.code));
  const flags = [...new Set(codes ?? [])];
  if (flags.some((c) => !known.has(c))) return null;
  return { flags, emergency: flags.length > 0 };
}

export function canTransition(from: HomeVisitStatus, to: HomeVisitStatus): boolean {
  return HOME_VISIT_TRANSITIONS[from]?.includes(to) ?? false;
}

/** Checklist ban đầu từ các bước của SOP; không có SOP thì dùng bộ tối thiểu */
export function buildChecklist(stepTitles: string[]): ChecklistItem[] {
  const titles = stepTitles.length
    ? stepTitles
    : ['Gọi xác nhận trước khi đi', 'Đối chiếu 2 thông tin nhận diện', 'Thực hiện dịch vụ', 'Dặn dò & hẹn lần sau'];
  return titles.map((title) => ({ title, done: false, doneAt: null, doneBy: null }));
}

export function checklistComplete(items: ChecklistItem[]): boolean {
  return items.every((i) => i.done);
}

/** Ngày các buổi của kế hoạch chăm sóc: startDate + i*interval (yyyy-mm-dd) */
export function carePlanDates(startDate: string, sessions: number, intervalDays: number): string[] {
  const base = Date.parse(`${startDate}T00:00:00Z`);
  return Array.from({ length: sessions }, (_, i) => new Date(base + i * intervalDays * 86_400_000).toISOString().slice(0, 10));
}

/** Câu thông báo người bệnh theo trạng thái chuyến đi (null = không báo) */
export function statusNotice(status: HomeVisitStatus, serviceLabel: string, when?: string): { title: string; body: string } | null {
  switch (status) {
    case HOME_VISIT_STATUS.SCHEDULED:
      return { title: `Đã xếp lịch ${serviceLabel.toLowerCase()}`, body: when ? `Đội chăm sóc sẽ đến lúc ${when}.` : 'Đội chăm sóc đã được phân công.' };
    case HOME_VISIT_STATUS.ON_THE_WAY:
      return { title: 'Đội chăm sóc đang trên đường đến', body: `${serviceLabel}: vui lòng giữ máy để đội liên hệ khi đến nơi.` };
    case HOME_VISIT_STATUS.COMPLETED:
      return { title: `Đã hoàn tất ${serviceLabel.toLowerCase()}`, body: 'Cảm ơn bạn. Kết quả và dặn dò được cập nhật trong hồ sơ.' };
    case HOME_VISIT_STATUS.CANCELLED:
      return { title: `Đã hủy ${serviceLabel.toLowerCase()}`, body: 'Điều phối viên sẽ liên hệ nếu cần đổi lịch.' };
    default:
      return null;
  }
}
