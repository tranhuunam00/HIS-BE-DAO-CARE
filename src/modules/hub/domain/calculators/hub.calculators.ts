export interface BreakEvenInput {
  actualRevenue: number;
  fixedCost: number;
  variableCostRate: number;
}

export interface BreakEvenResult {
  contributionMarginRatio: number;
  breakEvenRevenue: number | null;
  estimatedProfit: number;
  breakEvenProgressPercent: number | null;
  status: 'PROFITABLE' | 'BELOW_BREAK_EVEN' | 'NO_CONFIG';
}

export function calculateBreakEven(input: BreakEvenInput): BreakEvenResult {
  const rate = Math.min(99, Math.max(0, Number(input.variableCostRate) || 0));
  const fixed = Math.max(0, Number(input.fixedCost) || 0);
  const actual = Math.max(0, Number(input.actualRevenue) || 0);
  const contributionMarginRatio = Number((1 - rate / 100).toFixed(4));

  if (fixed === 0) {
    return {
      contributionMarginRatio,
      breakEvenRevenue: null,
      estimatedProfit: Math.round(actual * contributionMarginRatio),
      breakEvenProgressPercent: null,
      status: 'NO_CONFIG',
    };
  }

  const breakEvenRevenue = Math.round(fixed / contributionMarginRatio);
  const estimatedProfit = Math.round(actual * contributionMarginRatio - fixed);
  const breakEvenProgressPercent =
    breakEvenRevenue > 0 ? Math.round((actual / breakEvenRevenue) * 100) : 100;

  return {
    contributionMarginRatio,
    breakEvenRevenue,
    estimatedProfit,
    breakEvenProgressPercent,
    status: actual >= breakEvenRevenue ? 'PROFITABLE' : 'BELOW_BREAK_EVEN',
  };
}

export interface Salary3PInput {
  workedDays: number;
  standardWorkDays: number;
  completedVisits: number;
  generatedRevenue: number;
  p1BaseSalary: number;
  p2PositionAllowance: number;
  p3VisitCommission: number;
  p3RevenuePercent: number;
  bonusAmount?: number;
  deductionAmount?: number;
}

export interface Salary3PResult {
  p1Amount: number;
  p2Amount: number;
  p3Amount: number;
  totalSalary: number;
}

/**
 * Công thức Lương 3P:
 * - P1 (Vị trí/Công chuẩn): Base * min(workedDays / standardWorkDays, 1.2)
 * - P2 (Năng lực/Phụ cấp trách nhiệm): Allowance cố định
 * - P3 (Hiệu suất): completedVisits * visitCommission + generatedRevenue * revenuePercent%
 */
export function calculate3PSalary(input: Salary3PInput): Salary3PResult {
  const std = Math.max(1, Number(input.standardWorkDays) || 26);
  const worked = Math.max(0, Number(input.workedDays) || 0);
  const ratio = worked === 0 ? 0 : Math.min(worked / std, 1.2);
  const p1Amount = Math.round(Math.max(0, input.p1BaseSalary) * ratio);
  const p2Amount = worked > 0 ? Math.round(Math.max(0, input.p2PositionAllowance)) : 0;
  const p3Amount = Math.round(
    Math.max(0, input.completedVisits) * Math.max(0, input.p3VisitCommission) +
      (Math.max(0, input.generatedRevenue) * Math.max(0, input.p3RevenuePercent)) / 100,
  );
  const bonus = Math.max(0, Number(input.bonusAmount) || 0);
  const deduction = Math.max(0, Number(input.deductionAmount) || 0);
  const totalSalary = Math.max(0, p1Amount + p2Amount + p3Amount + bonus - deduction);
  return { p1Amount, p2Amount, p3Amount, totalSalary };
}
