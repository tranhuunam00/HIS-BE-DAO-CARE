import { addDaysIso, followUpAppointmentNote, isWorkingDay, pickFollowUpSlot } from '../follow-up.policy';

describe('follow-up.policy (hẹn tái khám)', () => {
  it('chọn khung 30 phút trống đầu tiên trong giờ mở cửa', () => {
    expect(pickFollowUpSlot('08:00', '17:00', [])).toEqual({ startTime: '08:00', endTime: '08:30' });
    expect(
      pickFollowUpSlot('08:00', '17:00', [
        { startTime: '08:00', endTime: '08:30' },
        { startTime: '08:30', endTime: '09:15' },
      ]),
    ).toEqual({ startTime: '09:30', endTime: '10:00' });
  });

  it('hôm nay: không chọn giờ đã qua; kín cả ngày -> null', () => {
    expect(pickFollowUpSlot('08:00', '17:00', [], '15:10')).toEqual({ startTime: '15:30', endTime: '16:00' });
    expect(pickFollowUpSlot('08:00', '09:00', [{ startTime: '08:00', endTime: '09:00' }])).toBeNull();
    expect(pickFollowUpSlot('08:00', '08:00', [])).toBeNull();
  });

  it('ngày làm việc theo cấu hình chi nhánh (trống = mọi ngày)', () => {
    expect(isWorkingDay('2026-12-27', ['Monday', 'Tuesday'])).toBe(false); // Chủ nhật
    expect(isWorkingDay('2026-12-28', ['Monday', 'Tuesday'])).toBe(true);
    expect(isWorkingDay('2026-12-27', null)).toBe(true);
  });

  it('cộng ngày qua cuối tháng/năm và ghi chú nguồn gốc', () => {
    expect(addDaysIso('2026-12-31', 1)).toBe('2027-01-01');
    expect(followUpAppointmentNote('LK261215-0001', ' Xem lại HA ')).toBe('Tái khám theo hẹn của bác sĩ (lượt khám LK261215-0001): Xem lại HA');
    expect(followUpAppointmentNote(null, null)).toBe('Tái khám theo hẹn của bác sĩ');
  });
});
