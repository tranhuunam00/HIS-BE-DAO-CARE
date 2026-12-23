import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  FollowUpCall,
  FollowUpCallFilter,
  IFollowUpCallRepository,
} from '../../domain/repositories/follow-up-call.repository.interface';
import { FollowUpCallOrmEntity } from '../database/follow-up-call.entity';

const SELECT = `
  SELECT c.id, c.visit_id, v.visit_code, c.patient_id, p.full_name AS patient_name, p.phone AS patient_phone,
         c.branch_id, s.full_name AS doctor_name, c.due_at, c.status, c.outcome_note, c.called_by, c.called_at,
         v.updated_at AS visit_ended_at,
         (SELECT d.name FROM his.medical_records r JOIN his.medical_record_diagnoses d ON d.medical_record_id = r.id
           WHERE r.visit_id = c.visit_id ORDER BY d.is_primary DESC, d.sort_order LIMIT 1) AS diagnosis
    FROM his.follow_up_calls c
    JOIN his.patient_visits v ON v.id = c.visit_id
    JOIN his.patients p ON p.id = c.patient_id
    LEFT JOIN his.staff s ON s.id = c.doctor_id`;

const toModel = (r: any): FollowUpCall => ({
  id: r.id,
  visitId: r.visit_id,
  visitCode: r.visit_code ?? null,
  patientId: r.patient_id,
  patientName: r.patient_name ?? null,
  patientPhone: r.patient_phone ?? null,
  branchId: r.branch_id,
  doctorName: r.doctor_name ?? null,
  diagnosis: r.diagnosis ?? null,
  dueAt: new Date(r.due_at),
  status: r.status,
  outcomeNote: r.outcome_note ?? null,
  calledBy: r.called_by ?? null,
  calledAt: r.called_at ? new Date(r.called_at) : null,
  visitEndedAt: r.visit_ended_at ? new Date(r.visit_ended_at) : null,
});

/** Số việc tối đa trả về một lần (đủ cho 1 ngày làm việc của điều dưỡng) */
const LIST_LIMIT = 300;

@Injectable()
export class FollowUpCallRepository implements IFollowUpCallRepository {
  constructor(private readonly dataSource: DataSource) {}

  async list(filter: FollowUpCallFilter): Promise<FollowUpCall[]> {
    if (filter.branchIds && filter.branchIds.length === 0) return [];
    const where: string[] = [];
    const params: unknown[] = [];
    if (filter.branchIds) {
      params.push(filter.branchIds);
      where.push(`c.branch_id = ANY($${params.length}::uuid[])`);
    }
    if (filter.status) {
      params.push(filter.status);
      where.push(`c.status = $${params.length}`);
    }
    if (filter.dueBefore) {
      params.push(filter.dueBefore);
      where.push(`c.due_at <= $${params.length}`);
    }
    params.push(LIST_LIMIT);
    const rows = await this.dataSource.query(
      `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY c.due_at LIMIT $${params.length}`,
      params,
    );
    return rows.map(toModel);
  }

  async findById(id: string): Promise<FollowUpCall | null> {
    const rows = await this.dataSource.query(`${SELECT} WHERE c.id = $1`, [id]);
    return rows[0] ? toModel(rows[0]) : null;
  }

  async update(id: string, patch: { status: string; outcomeNote: string | null; calledBy: string | null; calledAt: Date }): Promise<void> {
    await this.dataSource.getRepository(FollowUpCallOrmEntity).update({ id }, patch);
  }
}
