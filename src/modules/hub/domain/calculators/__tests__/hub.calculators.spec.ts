import { calculate3PSalary, calculateBreakEven } from '../hub.calculators';

describe('Hub Calculators (Break-Even & Lương 3P)', () => {
  it('tính điểm hòa vốn chuẩn và phân biệt có lãi / chưa đạt hòa vốn', () => {
    // Định phí 70tr, biến phí 30% -> tỷ lệ lãi gộp 70% -> hòa vốn = 100tr
    const below = calculateBreakEven({ actualRevenue: 80_000_000, fixedCost: 70_000_000, variableCostRate: 30 });
    expect(below).toMatchObject({
      contributionMarginRatio: 0.7,
      breakEvenRevenue: 100_000_000,
      estimatedProfit: -14_000_000,
      breakEvenProgressPercent: 80,
      status: 'BELOW_BREAK_EVEN',
    });

    const profit = calculateBreakEven({ actualRevenue: 150_000_000, fixedCost: 70_000_000, variableCostRate: 30 });
    expect(profit.status).toBe('PROFITABLE');
    expect(profit.estimatedProfit).toBe(35_000_000);
  });

  it('trả về NO_CONFIG khi chưa nhập định phí', () => {
    const res = calculateBreakEven({ actualRevenue: 20_000_000, fixedCost: 0, variableCostRate: 25 });
    expect(res.status).toBe('NO_CONFIG');
    expect(res.breakEvenRevenue).toBeNull();
  });

  it('tính Lương 3P đúng công chuẩn (giới hạn tối đa 1.2x P1) và không âm', () => {
    const full = calculate3PSalary({
      workedDays: 26,
      standardWorkDays: 26,
      completedVisits: 40,
      generatedRevenue: 100_000_000,
      p1BaseSalary: 10_000_000,
      p2PositionAllowance: 2_000_000,
      p3VisitCommission: 50_000,
      p3RevenuePercent: 5,
      bonusAmount: 1_000_000,
      deductionAmount: 500_000,
    });
    // P1=10M, P2=2M, P3=2M+5M=7M, +1M -0.5M = 19.5M
    expect(full).toEqual({
      p1Amount: 10_000_000,
      p2Amount: 2_000_000,
      p3Amount: 7_000_000,
      totalSalary: 19_500_000,
    });

    const zeroDays = calculate3PSalary({
      workedDays: 0,
      standardWorkDays: 26,
      completedVisits: 0,
      generatedRevenue: 0,
      p1BaseSalary: 10_000_000,
      p2PositionAllowance: 2_000_000,
      p3VisitCommission: 50_000,
      p3RevenuePercent: 5,
    });
    expect(zeroDays.totalSalary).toBe(0);
  });
});
