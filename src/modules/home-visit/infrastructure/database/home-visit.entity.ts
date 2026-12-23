import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import type { ChecklistItem } from '../../domain/policies/home-visit.policy';

/** Một chuyến khám / dịch vụ tại nhà (mục 3.1). Buổi của kế hoạch chăm sóc cũng là 1 chuyến. */
@Entity({ name: 'home_visits', schema: 'his' })
@Index(['branchId', 'status', 'scheduledDate'])
export class HomeVisitOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 30 })
  code: string;

  @Index()
  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @Column({ name: 'service_type', type: 'varchar', length: 30 })
  serviceType: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'varchar', length: 500 })
  address: string;

  @Column({ name: 'contact_phone', type: 'varchar', length: 20, nullable: true })
  contactPhone: string | null;

  @Column({ name: 'preferred_date', type: 'date', nullable: true })
  preferredDate: string | null;

  @Column({ name: 'preferred_time', type: 'varchar', length: 5, nullable: true })
  preferredTime: string | null;

  @Column({ name: 'scheduled_date', type: 'date', nullable: true })
  scheduledDate: string | null;

  @Column({ name: 'scheduled_time', type: 'varchar', length: 5, nullable: true })
  scheduledTime: string | null;

  @Column({ type: 'text', nullable: true })
  symptoms: string | null;

  @Column({ name: 'red_flags', type: 'jsonb', default: () => "'[]'" })
  redFlags: string[];

  @Column({ name: 'lead_staff_id', type: 'uuid', nullable: true })
  leadStaffId: string | null;

  @Column({ name: 'team_staff_ids', type: 'jsonb', default: () => "'[]'" })
  teamStaffIds: string[];

  @Column({ name: 'sop_code', type: 'varchar', length: 20, nullable: true })
  sopCode: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  checklist: ChecklistItem[];

  @Column({ name: 'care_plan_id', type: 'uuid', nullable: true })
  carePlanId: string | null;

  @Column({ name: 'session_no', type: 'integer', nullable: true })
  sessionNo: number | null;

  @Column({ name: 'departed_at', type: 'timestamptz', nullable: true })
  departedAt: Date | null;

  @Column({ name: 'arrived_at', type: 'timestamptz', nullable: true })
  arrivedAt: Date | null;

  @Column({ name: 'completed_at', type: 'timestamptz', nullable: true })
  completedAt: Date | null;

  @Column({ name: 'result_note', type: 'text', nullable: true })
  resultNote: string | null;

  @Column({ name: 'cancel_reason', type: 'text', nullable: true })
  cancelReason: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

/** Kế hoạch chăm sóc nhiều buổi tại nhà (VD: thay băng 10 buổi, cách ngày). */
@Entity({ name: 'home_care_plans', schema: 'his' })
export class HomeCarePlanOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @Column({ name: 'service_type', type: 'varchar', length: 30 })
  serviceType: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ name: 'total_sessions', type: 'integer' })
  totalSessions: number;

  @Column({ name: 'interval_days', type: 'integer' })
  intervalDays: number;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
