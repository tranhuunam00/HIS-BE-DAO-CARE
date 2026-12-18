import { buildContractAnalytics } from '../corporate.service';

describe('Corporate KSK Analytics', () => {
  it('tính đúng tỷ lệ hoàn thành, phân loại Loại I-V và theo phòng ban', () => {
    const analytics = buildContractAnalytics([
      { examStatus: 'COMPLETED', healthGrade: 'LOAI_1', department: 'Kỹ thuật' },
      { examStatus: 'COMPLETED', healthGrade: 'LOAI_2', department: 'Kỹ thuật' },
      { examStatus: 'CHECKED_IN', healthGrade: null, department: 'Kế toán' },
      { examStatus: 'PENDING', healthGrade: null, department: '' },
    ] as any);

    expect(analytics.total).toBe(4);
    expect(analytics.completed).toBe(2);
    expect(analytics.checkedIn).toBe(1);
    expect(analytics.pending).toBe(1);
    expect(analytics.completionRate).toBe(50);
    expect(analytics.grades).toEqual({
      LOAI_1: 1,
      LOAI_2: 1,
      LOAI_3: 0,
      LOAI_4: 0,
      LOAI_5: 0,
    });
    expect(analytics.departments).toEqual([
      { department: 'Kỹ thuật', total: 2, completed: 2 },
      { department: 'Kế toán', total: 1, completed: 0 },
      { department: 'Chưa phân phòng ban', total: 1, completed: 0 },
    ]);
  });

  it('trả về 0% an toàn khi hợp đồng chưa có nhân viên', () => {
    const analytics = buildContractAnalytics([]);
    expect(analytics.total).toBe(0);
    expect(analytics.completionRate).toBe(0);
  });
});
