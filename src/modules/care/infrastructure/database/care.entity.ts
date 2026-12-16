import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';

/** Dữ liệu số (numeric) đọc từ PostgreSQL là chuỗi → chuyển về number. */
const numeric = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) =>
    v === null || v === undefined ? null : Number(v),
};

@Entity({ name: 'households' })
export class HouseholdOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @ManyToOne(() => BranchOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'branch_id' })
  branch: BranchOrmEntity | null;

  @Column({ name: 'primary_doctor_id', type: 'uuid', nullable: true })
  primaryDoctorId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'primary_doctor_id' })
  primaryDoctor: StaffOrmEntity | null;

  @Column({ name: 'primary_nurse_id', type: 'uuid', nullable: true })
  primaryNurseId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'primary_nurse_id' })
  primaryNurse: StaffOrmEntity | null;

  @Column({ name: 'environment_note', type: 'text', nullable: true })
  environmentNote: string | null;

  @OneToMany(() => HouseholdMemberOrmEntity, (m) => m.household)
  members: HouseholdMemberOrmEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity({ name: 'household_members' })
export class HouseholdMemberOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'household_id', type: 'uuid' })
  householdId: string;

  @ManyToOne(() => HouseholdOrmEntity, (h) => h.members, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({ name: 'household_id' })
  household: HouseholdOrmEntity;

  /** Một hồ sơ chỉ thuộc một hộ (unique, null cho người thân không có hồ sơ) */
  @Index('UQ_household_members_patient', {
    unique: true,
    where: '"patient_id" IS NOT NULL',
  })
  @Column({ name: 'patient_id', type: 'uuid', nullable: true })
  patientId: string | null;

  @ManyToOne(() => PatientOrmEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity | null;

  @Column({
    name: 'display_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  displayName: string | null;

  @Column({ type: 'varchar', length: 30 })
  relation: string;

  @Column({ type: 'varchar', length: 10, default: 'VIEW' })
  access: string;

  @Column({ name: 'is_deceased', type: 'boolean', default: false })
  isDeceased: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'bp_threshold_sys', type: 'integer', nullable: true })
  bpThresholdSys: number | null;

  @Column({ name: 'bp_threshold_dia', type: 'integer', nullable: true })
  bpThresholdDia: number | null;

  @Column({
    name: 'glucose_threshold',
    type: 'numeric',
    precision: 5,
    scale: 1,
    nullable: true,
    transformer: numeric,
  })
  glucoseThreshold: number | null;

  @Column({ name: 'discharged_at', type: 'date', nullable: true })
  dischargedAt: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity({ name: 'home_vitals' })
@Index('IDX_home_vitals_patient_type_time', ['patientId', 'type', 'measuredAt'])
export class HomeVitalOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ type: 'integer', nullable: true })
  systolic: number | null;

  @Column({ type: 'integer', nullable: true })
  diastolic: number | null;

  @Column({
    type: 'numeric',
    precision: 7,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  value: number | null;

  @Column({ type: 'varchar', length: 20 })
  unit: string;

  @Column({ type: 'varchar', length: 10, default: 'APP' })
  source: string;

  @Column({ name: 'is_abnormal', type: 'boolean', default: false })
  isAbnormal: boolean;

  @Column({ name: 'measured_at', type: 'timestamp' })
  measuredAt: Date;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity({ name: 'care_alerts' })
@Index('IDX_care_alerts_patient_status', ['patientId', 'status'])
export class CareAlertOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'household_id', type: 'uuid', nullable: true })
  householdId: string | null;

  @Column({ type: 'varchar', length: 10 })
  level: string;

  @Column({ type: 'varchar', length: 30 })
  kind: string;

  @Column({ type: 'varchar', length: 500 })
  message: string;

  @Column({ type: 'varchar', length: 10, default: 'OPEN' })
  status: string;

  @Column({ name: 'sla_due_at', type: 'timestamp', nullable: true })
  slaDueAt: Date | null;

  @Column({ name: 'handled_at', type: 'timestamp', nullable: true })
  handledAt: Date | null;

  @Column({
    name: 'handled_by_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  handledByName: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity({ name: 'referrals' })
export class ReferralOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20, unique: true })
  code: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'visit_id', type: 'uuid', nullable: true })
  visitId: string | null;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @ManyToOne(() => BranchOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'branch_id' })
  branch: BranchOrmEntity | null;

  @Column({ name: 'from_doctor_id', type: 'uuid', nullable: true })
  fromDoctorId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'from_doctor_id' })
  fromDoctor: StaffOrmEntity | null;

  @Column({ type: 'varchar', length: 120 })
  specialty: string;

  @Column({ name: 'partner_facility_id', type: 'uuid', nullable: true })
  partnerFacilityId: string | null;

  @Column({ name: 'partner_name', type: 'varchar', length: 200 })
  partnerName: string;

  @Column({ type: 'varchar', length: 10, default: 'ROUTINE' })
  priority: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ name: 'diagnosis_codes', type: 'jsonb', default: () => "'[]'" })
  diagnosisCodes: string[];

  @Column({ name: 'current_medications', type: 'text', nullable: true })
  currentMedications: string | null;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  attachments: Array<{
    label: string;
    date?: string | null;
    kind?: string | null;
    url?: string | null;
  }>;

  @Column({ type: 'varchar', length: 20, default: 'SENT' })
  status: string;

  @Index('UQ_referrals_access_token', { unique: true })
  @Column({ name: 'access_token', type: 'uuid' })
  accessToken: string;

  @Column({ name: 'access_expires_at', type: 'timestamp' })
  accessExpiresAt: Date;

  @Column({ name: 'otp_code', type: 'varchar', length: 10 })
  otpCode: string;

  @Column({ name: 'counter_diagnosis', type: 'text', nullable: true })
  counterDiagnosis: string | null;

  @Column({ name: 'counter_treatment', type: 'text', nullable: true })
  counterTreatment: string | null;

  @Column({ name: 'counter_recommendation', type: 'text', nullable: true })
  counterRecommendation: string | null;

  @Column({
    name: 'counter_attachment_url',
    type: 'varchar',
    length: 500,
    nullable: true,
  })
  counterAttachmentUrl: string | null;

  @Column({
    name: 'counter_source',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  counterSource: string | null;

  @Column({ name: 'counter_at', type: 'timestamp', nullable: true })
  counterAt: Date | null;

  @Column({ name: 'reviewed_at', type: 'timestamp', nullable: true })
  reviewedAt: Date | null;

  @Column({
    name: 'reviewed_by_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  reviewedByName: string | null;

  @Column({ name: 'review_note', type: 'text', nullable: true })
  reviewNote: string | null;

  @Column({ name: 'reminded_at', type: 'timestamp', nullable: true })
  remindedAt: Date | null;

  @Column({ name: 'access_log', type: 'jsonb', default: () => "'[]'" })
  accessLog: Array<{ at: string; action: string; ip?: string | null }>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}

@Entity({ name: 'vaccinations' })
@Index('IDX_vaccinations_patient', ['patientId'])
export class VaccinationOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'vaccine_code', type: 'varchar', length: 50 })
  vaccineCode: string;

  @Column({ name: 'vaccine_name', type: 'varchar', length: 200 })
  vaccineName: string;

  @Column({ name: 'dose_no', type: 'integer', default: 1 })
  doseNo: number;

  @Column({ name: 'administered_at', type: 'date' })
  administeredAt: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  place: string | null;

  @Column({ type: 'varchar', length: 20, default: 'SELF_DECLARED' })
  source: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity({ name: 'screening_results' })
@Index('IDX_screening_results_patient', ['patientId'])
export class ScreeningResultOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'tool_id', type: 'varchar', length: 50 })
  toolId: string;

  @Column({ name: 'tool_name', type: 'varchar', length: 200 })
  toolName: string;

  @Column({
    type: 'numeric',
    precision: 7,
    scale: 2,
    nullable: true,
    transformer: numeric,
  })
  score: number | null;

  @Column({ type: 'varchar', length: 10 })
  level: string;

  @Column({ type: 'varchar', length: 500 })
  summary: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  answers: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}

@Entity({ name: 'medication_intakes' })
@Index(
  'UQ_medication_intakes_dose',
  ['patientId', 'medicationName', 'doseDate', 'slot'],
  { unique: true },
)
export class MedicationIntakeOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'medication_name', type: 'varchar', length: 255 })
  medicationName: string;

  @Column({ name: 'dose_date', type: 'date' })
  doseDate: string;

  @Column({ type: 'varchar', length: 10 })
  slot: string;

  @Column({ name: 'taken_at', type: 'timestamp' })
  takenAt: Date;
}
