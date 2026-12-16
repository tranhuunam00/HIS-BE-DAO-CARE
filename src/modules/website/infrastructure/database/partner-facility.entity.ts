import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Cơ sở y tế / bác sĩ chuyên khoa / nhà thuốc liên kết (Danh bạ tại địa phương). */
@Entity({ name: 'partner_facilities' })
export class PartnerFacilityOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  /** Bác sĩ chuyên khoa: nơi công tác (bệnh viện đối tác) */
  @Column({ type: 'varchar', length: 200, nullable: true })
  organization: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  specialty: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  province: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  district: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  address: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone: string | null;

  /** Giờ làm việc dạng chữ (vd "T2 – T7 · 07:00 – 17:00", "Theo lịch bệnh viện") */
  @Column({
    name: 'working_hours',
    type: 'varchar',
    length: 120,
    nullable: true,
  })
  workingHours: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  latitude: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  longitude: string | null;

  @Column({ name: 'accepts_referral', type: 'boolean', default: false })
  acceptsReferral: boolean;

  @Column({ name: 'accepts_insurance', type: 'boolean', default: false })
  acceptsInsurance: boolean;

  @Column({ name: 'open_24h', type: 'boolean', default: false })
  open24h: boolean;

  @Column({ name: 'home_delivery', type: 'boolean', default: false })
  homeDelivery: boolean;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
