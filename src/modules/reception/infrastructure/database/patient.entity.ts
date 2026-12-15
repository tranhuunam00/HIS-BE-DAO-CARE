import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index } from 'typeorm';

@Entity({ name: 'patients' })
export class PatientOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_code', unique: true })
  patientCode: string;

  @Column({ name: 'full_name' })
  fullName: string;

  @Column({ type: 'date', nullable: true })
  dob: string | null;

  @Column()
  gender: string; // 'MALE' | 'FEMALE' | 'OTHER'

  // Cả gia đình có thể dùng chung 1 SĐT (mỗi người 1 hồ sơ) — không UNIQUE
  @Index('IDX_patients_phone')
  @Column()
  phone: string;

  @Column({ type: 'varchar', nullable: true })
  email: string | null;

  @Column({ type: 'varchar', nullable: true })
  address: string | null;

  @Column({ type: 'varchar', nullable: true })
  cccd: string | null;

  @Column({ name: 'guardian_name', type: 'varchar', nullable: true })
  guardianName: string | null;

  @Column({ name: 'guardian_phone', type: 'varchar', nullable: true })
  guardianPhone: string | null;

  @Column({ name: 'guardian_relation', type: 'varchar', nullable: true })
  guardianRelation: string | null;

  @Column({ name: 'avatar_url', type: 'varchar', nullable: true })
  avatarUrl: string | null;

  /** Tiền sử bệnh bản thân (quản lý qua module clinical) */
  @Column({ name: 'medical_history', type: 'text', nullable: true, select: false })
  medicalHistory: string | null;

  /** Tiền sử gia đình (quản lý qua module clinical) */
  @Column({ name: 'family_history', type: 'text', nullable: true, select: false })
  familyHistory: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
