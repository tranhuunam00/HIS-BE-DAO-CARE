import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn } from 'typeorm';

/** Danh mục bệnh/nhóm bệnh phòng khám cho phép khám từ xa (quản trị viên tự rà soát theo quy định). */
@Entity({ name: 'telehealth_conditions', schema: 'his' })
export class TelehealthConditionOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 20 })
  code: string;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ name: 'group_name', type: 'varchar', length: 100, nullable: true })
  groupName: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;
}

/** Bản ghi người bệnh đồng ý khám từ xa (lưu lại phiên bản điều khoản và lý do khám). */
@Entity({ name: 'telehealth_consents', schema: 'his' })
export class TelehealthConsentOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'condition_code', type: 'varchar', length: 20 })
  conditionCode: string;

  @Column({ name: 'condition_name', type: 'varchar', length: 255 })
  conditionName: string;

  @Column({ name: 'symptom_note', type: 'text', nullable: true })
  symptomNote: string | null;

  @Column({ name: 'terms_version', type: 'varchar', length: 20 })
  termsVersion: string;

  @Column({ name: 'consented_by', type: 'uuid' })
  consentedBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
