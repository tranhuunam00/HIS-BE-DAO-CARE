import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { MEDICAL_RECORD_STATUS } from '../../domain/constants/clinical.constants';
import { MedicalRecordDiagnosisOrmEntity } from './medical-record-diagnosis.entity';

/** Bệnh án điện tử (SOAP) – 1 bệnh án cho 1 lượt khám. */
@Entity({ name: 'medical_records' })
@Index('IDX_medical_records_patient', ['patientId'])
export class MedicalRecordOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'visit_id', type: 'uuid', unique: true })
  visitId: string;

  @OneToOne(() => PatientVisitOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'visit_id' })
  visit: PatientVisitOrmEntity;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity)
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ name: 'doctor_id', type: 'uuid', nullable: true })
  doctorId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'doctor_id' })
  doctor: StaffOrmEntity | null;

  @Column({ type: 'text', nullable: true })
  subjective: string | null;

  @Column({ type: 'text', nullable: true })
  objective: string | null;

  @Column({ type: 'text', nullable: true })
  assessment: string | null;

  @Column({ type: 'text', nullable: true })
  plan: string | null;

  @Column({ type: 'text', nullable: true })
  advice: string | null;

  @Column({ name: 'follow_up_date', type: 'date', nullable: true })
  followUpDate: string | null;

  @Column({ name: 'follow_up_note', type: 'varchar', length: 255, nullable: true })
  followUpNote: string | null;

  /** Lịch hẹn tái khám tự tạo khi hoàn tất bệnh án */
  @Column({ name: 'follow_up_appointment_id', type: 'uuid', nullable: true })
  followUpAppointmentId: string | null;

  @Column({ type: 'varchar', default: MEDICAL_RECORD_STATUS.DRAFT })
  status: string; // DRAFT | FINALIZED

  @Column({ name: 'finalized_at', type: 'timestamp', nullable: true })
  finalizedAt: Date | null;

  @Column({ name: 'finalized_by_user_id', type: 'uuid', nullable: true })
  finalizedByUserId: string | null;

  @OneToMany(() => MedicalRecordDiagnosisOrmEntity, (d) => d.medicalRecord, { cascade: false })
  diagnoses: MedicalRecordDiagnosisOrmEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
