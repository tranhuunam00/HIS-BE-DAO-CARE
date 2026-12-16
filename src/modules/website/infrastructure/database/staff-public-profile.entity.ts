import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';

/** Hồ sơ hiển thị công khai của bác sĩ/điều dưỡng trên website (tách khỏi hồ sơ nhân sự nội bộ). */
@Entity({ name: 'staff_public_profiles' })
export class StaffPublicProfileOrmEntity {
  @PrimaryColumn({ name: 'staff_id', type: 'uuid' })
  staffId: string;

  @OneToOne(() => StaffOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staff_id' })
  staff: StaffOrmEntity;

  @Column({ type: 'text', nullable: true })
  bio: string | null;

  /** Ngôn ngữ khám (vd ["Việt", "Anh"]) */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  languages: string[];

  /** Thế mạnh chuyên môn (vd ["Tăng huyết áp", "Đái tháo đường"]) */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  expertise: string[];

  /** Năm bắt đầu hành nghề, để tính số năm kinh nghiệm */
  @Column({ name: 'practice_since_year', type: 'integer', nullable: true })
  practiceSinceYear: number | null;

  /** Số hộ gia đình tối đa bác sĩ nhận phụ trách */
  @Column({ name: 'family_capacity', type: 'integer', nullable: true })
  familyCapacity: number | null;

  /** Bác sĩ còn nhận hộ mới (bật/tắt thủ công, ngoài giới hạn familyCapacity) */
  @Column({ name: 'is_accepting_families', type: 'boolean', default: true })
  isAcceptingFamilies: boolean;

  /** Hiện trên trang Bác sĩ gia đình */
  @Column({ name: 'is_listed', type: 'boolean', default: true })
  isListed: boolean;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
