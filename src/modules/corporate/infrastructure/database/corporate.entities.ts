import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

const numeric = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) => (v === null || v === undefined ? 0 : Number(v)),
};

@Entity({ name: 'corporate_clients', schema: 'his' })
export class CorporateClientOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  code: string;

  @Column({ name: 'company_name', type: 'varchar', length: 250 })
  companyName: string;

  @Column({ name: 'tax_code', type: 'varchar', length: 30, nullable: true })
  taxCode: string | null;

  @Column({ name: 'contact_name', type: 'varchar', length: 150 })
  contactName: string;

  @Column({ name: 'contact_phone', type: 'varchar', length: 30 })
  contactPhone: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 150, nullable: true })
  contactEmail: string | null;

  @Column({ type: 'text', nullable: true })
  address: string | null;

  @Column({ name: 'access_token', type: 'varchar', length: 64, unique: true })
  accessToken: string;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'corporate_contracts', schema: 'his' })
export class CorporateContractOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_code', type: 'varchar', length: 40, unique: true })
  contractCode: string;

  @Column({ name: 'corporate_id', type: 'uuid' })
  corporateId: string;

  @ManyToOne(() => CorporateClientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'corporate_id' })
  corporate: CorporateClientOrmEntity;

  @Column({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @Column({ type: 'varchar', length: 250 })
  title: string;

  @Column({ name: 'package_name', type: 'varchar', length: 200 })
  packageName: string;

  @Column({ name: 'exam_start_date', type: 'date' })
  examStartDate: string;

  @Column({ name: 'exam_end_date', type: 'date' })
  examEndDate: string;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  unitPrice: number;

  @Column({ name: 'total_employees', type: 'integer', default: 0 })
  totalEmployees: number;

  @Column({ name: 'completed_employees', type: 'integer', default: 0 })
  completedEmployees: number;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: string;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'corporate_examinees', schema: 'his' })
@Index('IDX_corporate_examinees_contract', ['contractId', 'examStatus'])
export class CorporateExamineeOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'contract_id', type: 'uuid' })
  contractId: string;

  @Column({ name: 'employee_code', type: 'varchar', length: 60, nullable: true })
  employeeCode: string | null;

  @Column({ name: 'full_name', type: 'varchar', length: 150 })
  fullName: string;

  @Column({ type: 'date', nullable: true })
  dob: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  gender: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 150, nullable: true })
  department: string | null;

  @Column({ name: 'patient_id', type: 'uuid', nullable: true })
  patientId: string | null;

  @Column({ name: 'exam_date', type: 'date', nullable: true })
  examDate: string | null;

  @Column({ name: 'exam_status', type: 'varchar', length: 20, default: 'PENDING' })
  examStatus: string; // 'PENDING' | 'CHECKED_IN' | 'COMPLETED'

  @Column({ name: 'bmi_summary', type: 'varchar', length: 120, nullable: true })
  bmiSummary: string | null;

  @Column({ name: 'bp_summary', type: 'varchar', length: 60, nullable: true })
  bpSummary: string | null;

  @Column({ name: 'health_grade', type: 'varchar', length: 20, nullable: true })
  healthGrade: string | null; // 'LOAI_1' | 'LOAI_2' | 'LOAI_3' | 'LOAI_4' | 'LOAI_5'

  @Column({ name: 'doctor_conclusion', type: 'text', nullable: true })
  doctorConclusion: string | null;

  @Column({ type: 'text', nullable: true })
  recommendations: string | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
