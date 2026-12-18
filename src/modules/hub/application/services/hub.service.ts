import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import {
  HubCrmCampaignOrmEntity,
  HubKpiTargetOrmEntity,
  HubPayrollOrmEntity,
  HubSalaryConfigOrmEntity,
} from '../../infrastructure/database/hub.entities';
import {
  CreateCrmCampaignDto,
  GeneratePayrollDto,
  UpdatePayrollDto,
  UpsertKpiTargetDto,
  UpsertSalaryConfigDto,
} from '../dtos/hub.dto';
import { calculate3PSalary, calculateBreakEven } from '../../domain/calculators/hub.calculators';
import { RealtimeService } from '../../../realtime/application/services/realtime.service';
import type { RequestUser } from '../../../reception/infrastructure/services/patient-access.service';

@Injectable()
export class HubService {
  constructor(
    @InjectRepository(HubKpiTargetOrmEntity)
    private readonly kpiRepo: Repository<HubKpiTargetOrmEntity>,
    @InjectRepository(HubSalaryConfigOrmEntity)
    private readonly salaryConfigRepo: Repository<HubSalaryConfigOrmEntity>,
    @InjectRepository(HubPayrollOrmEntity)
    private readonly payrollRepo: Repository<HubPayrollOrmEntity>,
    @InjectRepository(HubCrmCampaignOrmEntity)
    private readonly crmRepo: Repository<HubCrmCampaignOrmEntity>,
    private readonly dataSource: DataSource,
    private readonly realtimeService: RealtimeService,
  ) {}

  private periodBounds(periodMonth: string) {
    const [y, m] = periodMonth.split('-').map(Number);
    const start = `${periodMonth}-01`;
    const nextMonth = m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, '0')}-01`;
    return { start, nextMonth };
  }

  async getChainOverview(periodMonth: string, branchId?: string) {
    const { start, nextMonth } = this.periodBounds(periodMonth);

    const branches: Array<{ id: string; code: string; name: string }> = await this.dataSource.query(
      `SELECT id, code, name FROM "his"."branches" WHERE is_active = true ${branchId ? 'AND id = $1' : ''} ORDER BY name ASC`,
      branchId ? [branchId] : [],
    );

    const targets = await this.kpiRepo.find({ where: { periodMonth } });
    const targetMap = new Map(targets.map((t) => [t.branchId ?? 'CHAIN', t]));

    const revenueRows: Array<{ branch_id: string; total: string }> = await this.dataSource.query(
      `SELECT v.branch_id, COALESCE(SUM(p.amount), 0) AS total
         FROM "his"."payments" p
         JOIN "his"."orders" o ON o.id = p.order_id
         JOIN "his"."patient_visits" v ON v.id = o.visit_id
        WHERE p.status = 'SUCCESS' AND p.paid_at >= $1::date AND p.paid_at < $2::date
        GROUP BY v.branch_id`,
      [start, nextMonth],
    );
    const revMap = new Map(revenueRows.map((r) => [r.branch_id, Number(r.total)]));

    const visitRows: Array<{ branch_id: string; cnt: string }> = await this.dataSource.query(
      `SELECT branch_id, COUNT(*) AS cnt
         FROM "his"."patient_visits"
        WHERE created_at >= $1::date AND created_at < $2::date
        GROUP BY branch_id`,
      [start, nextMonth],
    );
    const visitMap = new Map(visitRows.map((r) => [r.branch_id, Number(r.cnt)]));

    const hhRows: Array<{ branch_id: string | null; cnt: string }> = await this.dataSource.query(
      `SELECT branch_id, COUNT(*) AS cnt FROM "his"."households" GROUP BY branch_id`,
    );
    const hhMap = new Map(hhRows.map((r) => [r.branch_id ?? 'NONE', Number(r.cnt)]));

    const branchCards = branches.map((b) => {
      const actualRevenue = revMap.get(b.id) ?? 0;
      const actualVisits = visitMap.get(b.id) ?? 0;
      const households = hhMap.get(b.id) ?? 0;
      const tgt = targetMap.get(b.id);
      const breakEven = calculateBreakEven({
        actualRevenue,
        fixedCost: tgt?.fixedCost ?? 0,
        variableCostRate: tgt?.variableCostRate ?? 30,
      });
      return {
        branchId: b.id,
        branchCode: b.code,
        branchName: b.name,
        actualRevenue,
        revenueTarget: tgt?.revenueTarget ?? 0,
        actualVisits,
        visitTarget: tgt?.visitTarget ?? 0,
        households,
        newHouseholdTarget: tgt?.newHouseholdTarget ?? 0,
        fixedCost: tgt?.fixedCost ?? 0,
        variableCostRate: tgt?.variableCostRate ?? 30,
        ...breakEven,
      };
    });

    const totalRevenue = branchCards.reduce((s, x) => s + x.actualRevenue, 0);
    const totalVisits = branchCards.reduce((s, x) => s + x.actualVisits, 0);
    const totalFixedCost = branchCards.reduce((s, x) => s + x.fixedCost, 0);
    const chainTarget = targetMap.get('CHAIN');

    const [careMetrics] = await this.dataSource.query(`
      SELECT
        (SELECT COUNT(*) FROM "his"."care_alerts" WHERE level = 'RED' AND status = 'OPEN') AS open_red_alerts,
        (SELECT COUNT(*) FROM "his"."referrals" WHERE status = 'REVIEWED') AS reviewed_referrals,
        (SELECT COUNT(*) FROM "his"."referrals" WHERE status != 'CANCELLED') AS total_referrals,
        (SELECT COUNT(*) FROM "his"."staff" WHERE is_active = true) AS active_staff,
        (SELECT ROUND(AVG(five_star_rate), 1) FROM "his"."staff_public_profiles" WHERE five_star_rate IS NOT NULL) AS avg_five_star
    `);

    const bsc = {
      financial: {
        label: 'Tài chính & Hòa vốn',
        actualRevenue: totalRevenue,
        revenueTarget: chainTarget?.revenueTarget || branchCards.reduce((s, x) => s + x.revenueTarget, 0),
        totalFixedCost,
        chainBreakEven: calculateBreakEven({
          actualRevenue: totalRevenue,
          fixedCost: totalFixedCost || chainTarget?.fixedCost || 0,
          variableCostRate: chainTarget?.variableCostRate ?? 30,
        }),
      },
      customer: {
        label: 'Khách hàng & Gắn bó',
        totalHouseholds: hhRows.reduce((s, r) => s + Number(r.cnt), 0),
        avgFiveStarRate: careMetrics?.avg_five_star ? Number(careMetrics.avg_five_star) : null,
      },
      internalProcess: {
        label: 'Quy trình nội bộ',
        totalVisits,
        openRedAlerts: Number(careMetrics?.open_red_alerts ?? 0),
        referralCloseRate:
          Number(careMetrics?.total_referrals ?? 0) > 0
            ? Math.round((Number(careMetrics.reviewed_referrals) / Number(careMetrics.total_referrals)) * 100)
            : null,
      },
      learningGrowth: {
        label: 'Học hỏi & Phát triển',
        activeStaff: Number(careMetrics?.active_staff ?? 0),
      },
    };

    return { periodMonth, branches: branchCards, bsc };
  }

  async upsertKpiTarget(userId: string, dto: UpsertKpiTargetDto) {
    const existing = await this.kpiRepo
      .createQueryBuilder('k')
      .where('k.period_month = :pm', { pm: dto.periodMonth })
      .andWhere(dto.branchId ? 'k.branch_id = :bid' : 'k.branch_id IS NULL', { bid: dto.branchId })
      .getOne();

    if (existing) {
      existing.revenueTarget = dto.revenueTarget;
      existing.visitTarget = dto.visitTarget;
      existing.newHouseholdTarget = dto.newHouseholdTarget;
      existing.fixedCost = dto.fixedCost;
      existing.variableCostRate = dto.variableCostRate;
      return this.kpiRepo.save(existing);
    }

    return this.kpiRepo.save(
      this.kpiRepo.create({
        branchId: dto.branchId ?? null,
        periodMonth: dto.periodMonth,
        revenueTarget: dto.revenueTarget,
        visitTarget: dto.visitTarget,
        newHouseholdTarget: dto.newHouseholdTarget,
        fixedCost: dto.fixedCost,
        variableCostRate: dto.variableCostRate,
        createdBy: userId,
      }),
    );
  }

  async listSalaryConfigs() {
    const staffList: Array<{ id: string; code: string; full_name: string; title: string }> =
      await this.dataSource.query(
        `SELECT s.id, s.staff_code AS code, s.full_name, s.title
           FROM "his"."staff" s
          WHERE s.is_active = true
          ORDER BY s.full_name ASC`,
      );
    const configs = await this.salaryConfigRepo.find();
    const cfgMap = new Map(configs.map((c) => [c.staffId, c]));
    return staffList.map((s) => ({
      ...(cfgMap.get(s.id) ?? {
        p1BaseSalary: 10000000,
        p2PositionAllowance: 2000000,
        p3VisitCommission: 50000,
        p3RevenuePercent: 5,
        standardWorkDays: 26,
      }),
      staffId: s.id,
      staffCode: s.code,
      fullName: s.full_name,
      title: s.title,
    }));
  }

  async upsertSalaryConfig(dto: UpsertSalaryConfigDto) {
    const existing = await this.salaryConfigRepo.findOneBy({ staffId: dto.staffId });
    if (existing) {
      Object.assign(existing, dto);
      return this.salaryConfigRepo.save(existing);
    }
    return this.salaryConfigRepo.save(this.salaryConfigRepo.create(dto));
  }

  async listPayrolls(periodMonth: string, branchId?: string) {
    return this.payrollRepo.find({
      where: branchId ? { periodMonth, branchId } : { periodMonth },
      order: { totalSalary: 'DESC', staffName: 'ASC' },
    });
  }

  async generatePayroll(dto: GeneratePayrollDto) {
    const { start, nextMonth } = this.periodBounds(dto.periodMonth);
    const staffRows: Array<{ id: string; code: string; full_name: string; title: string; branch_id: string | null }> =
      await this.dataSource.query(
        `SELECT s.id, s.staff_code AS code, s.full_name, s.title,
                (SELECT sa.branch_id FROM "his"."staff_assignments" sa WHERE sa.staff_id = s.id AND sa.is_primary = true LIMIT 1) AS branch_id
           FROM "his"."staff" s
          WHERE s.is_active = true`,
      );

    const filteredStaff = dto.branchId
      ? staffRows.filter((s) => s.branch_id === dto.branchId)
      : staffRows;

    const attRows: Array<{ staff_id: string; days: string }> = await this.dataSource.query(
      `SELECT staff_id, COUNT(DISTINCT date) AS days
         FROM "his"."staff_attendances"
        WHERE date >= $1::date AND date < $2::date
        GROUP BY staff_id`,
      [start, nextMonth],
    );
    const attMap = new Map(attRows.map((a) => [a.staff_id, Number(a.days)]));

    const visitRows: Array<{ current_doctor_id: string; cnt: string; rev: string }> =
      await this.dataSource.query(
        `SELECT v.current_doctor_id,
                COUNT(DISTINCT v.id) AS cnt,
                COALESCE(SUM(CASE WHEN p.status = 'SUCCESS' THEN p.amount ELSE 0 END), 0) AS rev
           FROM "his"."patient_visits" v
           LEFT JOIN "his"."orders" o ON o.visit_id = v.id
           LEFT JOIN "his"."payments" p ON p.order_id = o.id
          WHERE v.current_doctor_id IS NOT NULL
            AND v.created_at >= $1::date AND v.created_at < $2::date
          GROUP BY v.current_doctor_id`,
        [start, nextMonth],
      );
    const visitMap = new Map(
      visitRows.map((v) => [
        v.current_doctor_id,
        { visits: Number(v.cnt), revenue: Number(v.rev) },
      ]),
    );

    const configs = await this.salaryConfigRepo.find();
    const cfgMap = new Map(configs.map((c) => [c.staffId, c]));

    const results: HubPayrollOrmEntity[] = [];
    for (const st of filteredStaff) {
      const cfg = cfgMap.get(st.id) ?? {
        p1BaseSalary: 10000000,
        p2PositionAllowance: 2000000,
        p3VisitCommission: 50000,
        p3RevenuePercent: 5,
        standardWorkDays: 26,
      };
      const workedDays = attMap.get(st.id) ?? 0;
      const perf = visitMap.get(st.id) ?? { visits: 0, revenue: 0 };
      const existing = await this.payrollRepo.findOne({
        where: { staffId: st.id, periodMonth: dto.periodMonth },
      });
      const calc = calculate3PSalary({
        workedDays,
        standardWorkDays: cfg.standardWorkDays,
        completedVisits: perf.visits,
        generatedRevenue: perf.revenue,
        p1BaseSalary: cfg.p1BaseSalary,
        p2PositionAllowance: cfg.p2PositionAllowance,
        p3VisitCommission: cfg.p3VisitCommission,
        p3RevenuePercent: cfg.p3RevenuePercent,
        bonusAmount: existing?.bonusAmount ?? 0,
        deductionAmount: existing?.deductionAmount ?? 0,
      });

      const payrollCode = existing?.payrollCode || `BL-${dto.periodMonth.replace('-', '')}-${st.code}`;
      const entity = existing ?? this.payrollRepo.create({ payrollCode, staffId: st.id, periodMonth: dto.periodMonth });
      entity.branchId = st.branch_id ?? null;
      entity.staffName = st.full_name;
      entity.roleName = st.title || 'STAFF';
      entity.workedDays = workedDays;
      entity.completedVisits = perf.visits;
      entity.generatedRevenue = perf.revenue;
      entity.p1Amount = calc.p1Amount;
      entity.p2Amount = calc.p2Amount;
      entity.p3Amount = calc.p3Amount;
      entity.totalSalary = calc.totalSalary;
      results.push(await this.payrollRepo.save(entity));
    }
    return results;
  }

  async updatePayroll(id: string, dto: UpdatePayrollDto) {
    const row = await this.payrollRepo.findOneBy({ id });
    if (!row) throw new NotFoundException('Không tìm thấy bảng lương');
    if (dto.bonusAmount !== undefined) row.bonusAmount = dto.bonusAmount;
    if (dto.deductionAmount !== undefined) row.deductionAmount = dto.deductionAmount;
    if (dto.status) row.status = dto.status;
    row.totalSalary = Math.max(
      0,
      row.p1Amount + row.p2Amount + row.p3Amount + row.bonusAmount - row.deductionAmount,
    );
    return this.payrollRepo.save(row);
  }

  async getCrmSegments() {
    const [counts] = await this.dataSource.query(`
      SELECT
        (SELECT COUNT(*) FROM (
           SELECT hm.patient_id
             FROM "his"."household_members" hm
             JOIN "his"."patient_visits" v ON v.patient_id = hm.patient_id
            WHERE hm.patient_id IS NOT NULL AND hm.is_deceased = false
            GROUP BY hm.patient_id
           HAVING MAX(v.created_at) < NOW() - INTERVAL '30 days'
         ) overdue) AS overdue_count,
        (SELECT COUNT(*) FROM (
           SELECT hm.patient_id
             FROM "his"."household_members" hm
             LEFT JOIN "his"."patient_visits" v ON v.patient_id = hm.patient_id
            WHERE hm.patient_id IS NOT NULL AND hm.is_deceased = false
            GROUP BY hm.patient_id
           HAVING MAX(v.created_at) IS NULL OR MAX(v.created_at) < NOW() - INTERVAL '90 days'
         ) inactive90) AS inactive_90_count,
        (SELECT COUNT(DISTINCT patient_id) FROM "his"."care_alerts" WHERE level = 'RED' AND status = 'OPEN') AS high_risk,
        (SELECT COUNT(DISTINCT patient_id) FROM "his"."household_members" WHERE patient_id IS NOT NULL AND is_deceased = false) AS all_members
    `);

    const campaigns = await this.crmRepo.find({
      order: { createdAt: 'DESC' },
      take: 30,
    });

    return {
      segments: [
        { key: 'ALL_MEMBERS', label: 'Toàn bộ thành viên hộ', count: Number(counts?.all_members ?? 0) },
        { key: 'HIGH_RISK', label: 'Cảnh báo đỏ chưa xử lý', count: Number(counts?.high_risk ?? 0) },
        { key: 'CHRONIC_OVERDUE', label: 'Mạn tính quá hạn tái khám > 30 ngày', count: Number(counts?.overdue_count ?? 0) },
        { key: 'INACTIVE_90D', label: 'Chưa khám lại trong 90 ngày', count: Number(counts?.inactive_90_count ?? 0) },
      ],
      campaigns,
    };
  }

  async createAndLaunchCampaign(user: RequestUser, dto: CreateCrmCampaignDto) {
    let sql = `SELECT DISTINCT hm.patient_id, hm.household_id FROM "his"."household_members" hm WHERE hm.patient_id IS NOT NULL AND hm.is_deceased = false LIMIT 50`;
    if (dto.segment === 'HIGH_RISK') {
      sql = `SELECT DISTINCT ca.patient_id, ca.household_id FROM "his"."care_alerts" ca WHERE ca.level = 'RED' AND ca.status = 'OPEN' LIMIT 50`;
    } else if (dto.segment === 'CHRONIC_OVERDUE') {
      sql = `
        SELECT hm.patient_id, MAX(hm.household_id::text)::uuid AS household_id
          FROM "his"."household_members" hm
          JOIN "his"."patient_visits" v ON v.patient_id = hm.patient_id
         WHERE hm.patient_id IS NOT NULL AND hm.is_deceased = false
         GROUP BY hm.patient_id
        HAVING MAX(v.created_at) < NOW() - INTERVAL '30 days'
         LIMIT 50`;
    } else if (dto.segment === 'INACTIVE_90D') {
      sql = `
        SELECT hm.patient_id, MAX(hm.household_id::text)::uuid AS household_id
          FROM "his"."household_members" hm
          LEFT JOIN "his"."patient_visits" v ON v.patient_id = hm.patient_id
         WHERE hm.patient_id IS NOT NULL AND hm.is_deceased = false
         GROUP BY hm.patient_id
        HAVING MAX(v.created_at) IS NULL OR MAX(v.created_at) < NOW() - INTERVAL '90 days'
         LIMIT 50`;
    }
    const targets: Array<{ patient_id: string; household_id: string | null }> = await this.dataSource.query(sql);

    let sentCount = 0;
    if (dto.channel === 'IN_APP_CHAT') {
      for (const t of targets) {
        try {
          const conv = await this.realtimeService.openConversation(user, {
            patientId: t.patient_id,
            householdId: t.household_id ?? undefined,
          });
          await this.realtimeService.sendMessage(user, conv.id, {
            content: `[${dto.title}] ${dto.messageTemplate}`,
            kind: 'TEXT',
          });
          sentCount += 1;
        } catch {
          /* bỏ qua từng hồ sơ lỗi */
        }
      }
    } else {
      sentCount = targets.length;
    }

    const code = `CRM-${Date.now().toString().slice(-6)}`;
    return this.crmRepo.save(
      this.crmRepo.create({
        code,
        title: dto.title.trim(),
        segment: dto.segment,
        channel: dto.channel,
        messageTemplate: dto.messageTemplate.trim(),
        targetCount: targets.length,
        sentCount,
        status: 'SENT',
        createdBy: user.sub,
      }),
    );
  }
}
