import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { Icd10OrmEntity } from '../../../medical/infrastructure/database/icd10.entity';
import { MedicalRecordOrmEntity } from './medical-record.entity';

/** Chẩn đoán của bệnh án. code/name là bản chụp từ danh mục ICD-10 tại thời điểm chẩn đoán. */
@Entity({ name: 'medical_record_diagnoses' })
export class MedicalRecordDiagnosisOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'medical_record_id', type: 'uuid' })
  medicalRecordId: string;

  @ManyToOne(() => MedicalRecordOrmEntity, (r) => r.diagnoses, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'medical_record_id' })
  medicalRecord: MedicalRecordOrmEntity;

  @Column({ name: 'icd10_id', type: 'uuid', nullable: true })
  icd10Id: string | null;

  @ManyToOne(() => Icd10OrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'icd10_id' })
  icd10: Icd10OrmEntity | null;

  @Column({ type: 'varchar', nullable: true })
  code: string | null;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'is_primary', type: 'boolean', default: false })
  isPrimary: boolean;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
