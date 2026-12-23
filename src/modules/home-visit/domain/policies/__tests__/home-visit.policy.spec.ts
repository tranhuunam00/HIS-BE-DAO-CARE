import { buildChecklist, canTransition, carePlanDates, checklistComplete, screenRedFlags, statusNotice } from '../home-visit.policy';

describe('home-visit.policy', () => {
  it('sàng lọc cấp cứu: có dấu hiệu → emergency, mã lạ → null', () => {
    expect(screenRedFlags([])).toEqual({ flags: [], emergency: false });
    expect(screenRedFlags(['CHEST_PAIN', 'CHEST_PAIN'])).toEqual({ flags: ['CHEST_PAIN'], emergency: true });
    expect(screenRedFlags(['ABC'])).toBeNull();
  });

  it('chỉ cho chuyển trạng thái theo đúng thứ tự chuyến đi', () => {
    expect(canTransition('NEW', 'SCHEDULED')).toBe(true);
    expect(canTransition('SCHEDULED', 'ARRIVED')).toBe(false);
    expect(canTransition('ARRIVED', 'COMPLETED')).toBe(true);
    expect(canTransition('COMPLETED', 'CANCELLED')).toBe(false);
    expect(canTransition('EMERGENCY_115', 'SCHEDULED')).toBe(false);
  });

  it('checklist lấy từ bước SOP, thiếu SOP dùng bộ tối thiểu', () => {
    expect(buildChecklist(['A', 'B']).map((i) => i.title)).toEqual(['A', 'B']);
    expect(buildChecklist([]).length).toBeGreaterThan(0);
    expect(checklistComplete([{ title: 'A', done: true, doneAt: null, doneBy: null }])).toBe(true);
  });

  it('kế hoạch nhiều buổi: ngày cách đều, qua tháng đúng', () => {
    expect(carePlanDates('2026-12-30', 3, 2)).toEqual(['2026-12-30', '2027-01-01', '2027-01-03']);
  });

  it('thông báo theo trạng thái', () => {
    expect(statusNotice('ON_THE_WAY', 'Khám tại nhà')?.title).toContain('đang trên đường');
    expect(statusNotice('ARRIVED', 'Khám tại nhà')).toBeNull();
  });
});
