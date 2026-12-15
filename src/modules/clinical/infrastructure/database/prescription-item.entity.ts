import { Column, CreateDateColumn, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { MedicationOrmEntity } from '../../../medical/infrastructure/database/medication.entity';
import { PrescriptionOrmEntity } from './prescription.entity';

/** Dòng thuốc. Tên/hoạt chất/hàm lượng/đơn vị là bản chụp từ danh mục thuốc lúc kê. */
@Entity({ name: 'prescription_items' })
export class PrescriptionItemOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'prescription_id', type: 'uuid' })
  prescriptionId: string;

  @ManyToOne(() => PrescriptionOrmEntity, (p) => p.items, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'prescription_id' })
  prescription: PrescriptionOrmEntity;

  @Column({ name: 'medication_id', type: 'uuid', nullable: true })
  medicationId: string | null;

  @ManyToOne(() => MedicationOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'medication_id' })
  medication: MedicationOrmEntity | null;

  @Column({ name: 'medication_name', type: 'varchar', length: 255 })
  medicationName: string;

  @Column({ name: 'active_ingredient', type: 'varchar', length: 255, nullable: true })
  activeIngredient: string | null;

  @Column({ type: 'varchar', nullable: true })
  concentration: string | null;

  @Column({ type: 'varchar', nullable: true })
  unit: string | null;

  @Column({ type: 'decimal', precision: 10, scale: 2, default: 0 })
  quantity: number;

  @Column({ type: 'varchar', length: 255, nullable: true })
  dosage: string | null;

  @Column({ type: 'integer', nullable: true })
  days: number | null;

  @Column({ type: 'varchar', nullable: true })
  route: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  note: string | null;

  @Column({ name: 'allergy_override_reason', type: 'varchar', length: 255, nullable: true })
  allergyOverrideReason: string | null;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
