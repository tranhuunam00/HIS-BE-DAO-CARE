import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

const numeric = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) => (v === null || v === undefined ? 0 : Number(v)),
};

@Entity({ name: 'hub_kpi_targets', schema: 'his' })
export class HubKpiTargetOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @Column({ name: 'period_month', type: 'varchar', length: 7 })
  periodMonth: string;

  @Column({ name: 'revenue_target', type: 'numeric', precision: 16, scale: 2, default: 0, transformer: numeric })
  revenueTarget: number;

  @Column({ name: 'visit_target', type: 'integer', default: 0 })
  visitTarget: number;

  @Column({ name: 'new_household_target', type: 'integer', default: 0 })
  newHouseholdTarget: number;

  @Column({ name: 'fixed_cost', type: 'numeric', precision: 16, scale: 2, default: 0, transformer: numeric })
  fixedCost: number;

  @Column({ name: 'variable_cost_rate', type: 'numeric', precision: 5, scale: 2, default: 30, transformer: numeric })
  variableCostRate: number;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'hub_salary_configs', schema: 'his' })
export class HubSalaryConfigOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'staff_id', type: 'uuid', unique: true })
  staffId: string;

  @Column({ name: 'p1_base_salary', type: 'numeric', precision: 14, scale: 2, default: 10000000, transformer: numeric })
  p1BaseSalary: number;

  @Column({ name: 'p2_position_allowance', type: 'numeric', precision: 14, scale: 2, default: 2000000, transformer: numeric })
  p2PositionAllowance: number;

  @Column({ name: 'p3_visit_commission', type: 'numeric', precision: 14, scale: 2, default: 50000, transformer: numeric })
  p3VisitCommission: number;

  @Column({ name: 'p3_revenue_percent', type: 'numeric', precision: 5, scale: 2, default: 5, transformer: numeric })
  p3RevenuePercent: number;

  @Column({ name: 'standard_work_days', type: 'integer', default: 26 })
  standardWorkDays: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'hub_payrolls', schema: 'his' })
export class HubPayrollOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'payroll_code', type: 'varchar', length: 40, unique: true })
  payrollCode: string;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @Column({ name: 'period_month', type: 'varchar', length: 7 })
  periodMonth: string;

  @Column({ name: 'staff_id', type: 'uuid' })
  staffId: string;

  @Column({ name: 'staff_name', type: 'varchar', length: 150 })
  staffName: string;

  @Column({ name: 'role_name', type: 'varchar', length: 60 })
  roleName: string;

  @Column({ name: 'worked_days', type: 'numeric', precision: 5, scale: 1, default: 0, transformer: numeric })
  workedDays: number;

  @Column({ name: 'completed_visits', type: 'integer', default: 0 })
  completedVisits: number;

  @Column({ name: 'generated_revenue', type: 'numeric', precision: 16, scale: 2, default: 0, transformer: numeric })
  generatedRevenue: number;

  @Column({ name: 'p1_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  p1Amount: number;

  @Column({ name: 'p2_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  p2Amount: number;

  @Column({ name: 'p3_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  p3Amount: number;

  @Column({ name: 'bonus_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  bonusAmount: number;

  @Column({ name: 'deduction_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  deductionAmount: number;

  @Column({ name: 'total_salary', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  totalSalary: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string; // 'DRAFT' | 'CONFIRMED' | 'PAID'

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'hub_crm_campaigns', schema: 'his' })
export class HubCrmCampaignOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'varchar', length: 40 })
  segment: string;

  @Column({ type: 'varchar', length: 30, default: 'IN_APP_CHAT' })
  channel: string;

  @Column({ name: 'message_template', type: 'text' })
  messageTemplate: string;

  @Column({ name: 'target_count', type: 'integer', default: 0 })
  targetCount: number;

  @Column({ name: 'sent_count', type: 'integer', default: 0 })
  sentCount: number;

  @Column({ type: 'varchar', length: 20, default: 'DRAFT' })
  status: string;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
