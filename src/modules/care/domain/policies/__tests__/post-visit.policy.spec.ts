import { followUpCallDueAt, medicationReminderText, medicationsForSlot, slotDueAt } from '../post-visit.policy';

describe('post-visit.policy (theo dõi sau khám)', () => {
  const items = [
    { name: 'Amlodipine 5mg', instruction: 'Uống 1 viên sáng · 30 ngày', days: null },
    { name: 'Metformin 500mg', instruction: 'Sáng 1 viên, tối 1 viên', days: 5 },
    { name: 'Vitamin C', instruction: null, days: null },
  ];

  it('chọn đúng thuốc theo buổi (không ghi buổi = sáng)', () => {
    expect(medicationsForSlot(items, '2026-12-20', '2026-12-21', 'MORNING')).toEqual(['Amlodipine 5mg', 'Metformin 500mg', 'Vitamin C']);
    expect(medicationsForSlot(items, '2026-12-20', '2026-12-21', 'NIGHT')).toEqual(['Metformin 500mg']);
    expect(medicationsForSlot(items, '2026-12-20', '2026-12-21', 'NOON')).toEqual([]);
  });

  it('hết số ngày dùng thì thôi nhắc; chưa tới ngày kê thì không nhắc', () => {
    expect(medicationsForSlot(items, '2026-12-20', '2026-12-25', 'NIGHT')).toEqual([]); // Metformin 5 ngày: 20..24
    expect(medicationsForSlot(items, '2026-12-20', '2027-01-19', 'MORNING')).toEqual(['Vitamin C']); // Amlodipine hết 30 ngày
    expect(medicationsForSlot(items, '2026-12-20', '2026-12-19', 'MORNING')).toEqual([]);
  });

  it('chỉ nhắc trong 60 phút kể từ giờ của buổi uống', () => {
    expect(slotDueAt('08:00')?.slot).toBe('MORNING');
    expect(slotDueAt('08:59')?.slot).toBe('MORNING');
    expect(slotDueAt('09:00')).toBeNull();
    expect(slotDueAt('20:30')?.slot).toBe('NIGHT');
  });

  it('câu nhắc gọn và hạn gọi hỏi thăm sau 48 giờ', () => {
    expect(medicationReminderText('tối', ['A', 'B', 'C', 'D', 'E']).body).toBe('A, B, C và 2 thuốc khác. Bấm "Đã uống" trên app sau khi uống.');
    expect(followUpCallDueAt(new Date('2026-12-21T03:00:00Z')).toISOString()).toBe('2026-12-23T03:00:00.000Z');
  });
});
