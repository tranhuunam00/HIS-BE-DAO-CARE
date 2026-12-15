import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';

@Entity({ name: 'patient_allergies' })
@Index('IDX_patient_allergies_patient', ['patientId'])
export class PatientAllergyOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @ManyToOne(() => PatientOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'patient_id' })
  patient: PatientOrmEntity;

  @Column({ type: 'varchar', length: 255 })
  allergen: string;

  @Column({ name: 'allergen_type', type: 'varchar' })
  allergenType: string; // DRUG | FOOD | OTHER

  @Column({ type: 'varchar', length: 255, nullable: true })
  reaction: string | null;

  @Column({ type: 'varchar', nullable: true })
  severity: string | null; // MILD | MODERATE | SEVERE

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
