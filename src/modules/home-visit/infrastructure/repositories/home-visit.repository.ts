import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { nextSequenceCode, todayIsoDate, toShortDate } from '../../../../common/database/sequence.helpers';
import { HOME_VISIT_CODE_PREFIX } from '../../domain/home-visit.constants';
import type {
  HomeCarePlan,
  HomeVisit,
  HomeVisitFilter,
  HomeVisitView,
  IHomeVisitRepository,
  NewHomeVisit,
} from '../../domain/repositories/home-visit.repository.interface';
import { HomeCarePlanOrmEntity, HomeVisitOrmEntity } from '../database/home-visit.entity';

const codePrefix = () => `${HOME_VISIT_CODE_PREFIX}${toShortDate(todayIsoDate())}-`;

@Injectable()
export class HomeVisitRepository implements IHomeVisitRepository {
  constructor(private readonly dataSource: DataSource) {}

  async create(input: NewHomeVisit): Promise<HomeVisit> {
    return this.dataSource.transaction(async (m) => {
      const code = await nextSequenceCode(m, HomeVisitOrmEntity, 'code', codePrefix());
      return m.getRepository(HomeVisitOrmEntity).save(m.getRepository(HomeVisitOrmEntity).create({ ...input, code }));
    });
  }

  async createPlanWithVisits(plan: Omit<HomeCarePlan, 'id' | 'createdAt'>, visits: NewHomeVisit[]): Promise<HomeCarePlan> {
    return this.dataSource.transaction(async (m) => {
      const saved = await m.getRepository(HomeCarePlanOrmEntity).save(m.getRepository(HomeCarePlanOrmEntity).create(plan));
      const repo = m.getRepository(HomeVisitOrmEntity);
      for (const v of visits) {
        const code = await nextSequenceCode(m, HomeVisitOrmEntity, 'code', codePrefix());
        await repo.save(repo.create({ ...v, code, carePlanId: saved.id }));
      }
      return saved;
    });
  }

  findById(id: string): Promise<HomeVisit | null> {
    return this.dataSource.getRepository(HomeVisitOrmEntity).findOneBy({ id });
  }

  async list(filter: HomeVisitFilter): Promise<HomeVisitView[]> {
    const qb = this.dataSource
      .getRepository(HomeVisitOrmEntity)
      .createQueryBuilder('v')
      .orderBy('COALESCE(v.scheduled_date, v.preferred_date)', 'ASC', 'NULLS LAST')
      .addOrderBy('v.created_at', 'DESC')
      .take(500);
    if (filter.branchIds) {
      if (!filter.branchIds.length) return [];
      qb.andWhere('v.branch_id IN (:...branchIds)', { branchIds: filter.branchIds });
    }
    if (filter.patientIds) {
      if (!filter.patientIds.length) return [];
      qb.andWhere('v.patient_id IN (:...patientIds)', { patientIds: filter.patientIds });
    }
    if (filter.ids) qb.andWhere('v.id IN (:...ids)', { ids: filter.ids.length ? filter.ids : [null] });
    if (filter.status) qb.andWhere('v.status = :status', { status: filter.status });
    if (filter.date) qb.andWhere('COALESCE(v.scheduled_date, v.preferred_date) = :date', { date: filter.date });
    if (filter.carePlanId) qb.andWhere('v.care_plan_id = :plan', { plan: filter.carePlanId });
    const rows = await qb.getMany();
    if (!rows.length) return [];

    const staffIds = [...new Set(rows.flatMap((r) => [r.leadStaffId, ...(r.teamStaffIds ?? [])]).filter(Boolean))] as string[];
    const [patients, staff, branches] = await Promise.all([
      this.dataSource.query(`SELECT id, full_name, phone FROM "his"."patients" WHERE id = ANY($1)`, [[...new Set(rows.map((r) => r.patientId))]]),
      staffIds.length ? this.dataSource.query(`SELECT id, full_name FROM "his"."staff" WHERE id = ANY($1)`, [staffIds]) : [],
      this.dataSource.query(`SELECT id, name FROM "his"."branches" WHERE id = ANY($1)`, [[...new Set(rows.map((r) => r.branchId))]]),
    ]);
    const pMap = new Map<string, { full_name: string; phone: string }>(patients.map((p: { id: string }) => [p.id, p]));
    const sMap = new Map<string, string>(staff.map((s: { id: string; full_name: string }) => [s.id, s.full_name]));
    const bMap = new Map<string, string>(branches.map((b: { id: string; name: string }) => [b.id, b.name]));
    return rows.map((r) => ({
      ...r,
      patientName: pMap.get(r.patientId)?.full_name ?? null,
      patientPhone: pMap.get(r.patientId)?.phone ?? null,
      branchName: bMap.get(r.branchId) ?? null,
      leadStaffName: r.leadStaffId ? (sMap.get(r.leadStaffId) ?? null) : null,
      teamStaffNames: (r.teamStaffIds ?? []).map((id) => sMap.get(id)).filter((n): n is string => !!n),
    }));
  }

  async update(id: string, patch: Partial<HomeVisit>): Promise<void> {
    await this.dataSource.getRepository(HomeVisitOrmEntity).update({ id }, patch as Partial<HomeVisitOrmEntity>);
  }

  findPlan(id: string): Promise<HomeCarePlan | null> {
    return this.dataSource.getRepository(HomeCarePlanOrmEntity).findOneBy({ id });
  }

  listPlans(patientId: string): Promise<HomeCarePlan[]> {
    return this.dataSource.getRepository(HomeCarePlanOrmEntity).find({ where: { patientId }, order: { createdAt: 'DESC' } });
  }

  async updatePlan(id: string, patch: Partial<HomeCarePlan>): Promise<void> {
    await this.dataSource.getRepository(HomeCarePlanOrmEntity).update({ id }, patch);
  }

  async staffInBranch(staffIds: string[], branchId: string): Promise<string[]> {
    if (!staffIds.length) return [];
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `SELECT DISTINCT s.id FROM "his"."staff" s
       JOIN "his"."staff_assignments" a ON a.staff_id = s.id
       WHERE s.id = ANY($1) AND s.is_active = true AND a.branch_id = $2`,
      [staffIds, branchId],
    );
    return rows.map((r) => r.id);
  }

  async sopStepTitles(sopCode: string): Promise<string[]> {
    const rows: Array<{ steps: Array<{ title?: string }> | null }> = await this.dataSource.query(
      `SELECT steps FROM "his"."health_contents" WHERE meta->>'code' = $1 AND is_published = true ORDER BY sort_order LIMIT 1`,
      [sopCode],
    );
    return (rows[0]?.steps ?? []).map((s) => s.title?.trim()).filter((t): t is string => !!t);
  }
}
