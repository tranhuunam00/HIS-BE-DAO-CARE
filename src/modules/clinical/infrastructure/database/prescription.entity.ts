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
import { PrescriptionItemOrmEntity } from './prescription-item.entity';

/** Đơn thuốc – 1 đơn cho 1 lượt khám. */
@Entity({ name: 'prescriptions' })
@Index('IDX_prescriptions_patient', ['patientId'])
export class PrescriptionOrmEntity {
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
  note: string | null;

  @OneToMany(() => PrescriptionItemOrmEntity, (i) => i.prescription, { cascade: false })
  items: PrescriptionItemOrmEntity[];

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
