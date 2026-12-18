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

  /** Tỷ lệ đánh giá 5 sao (%) hiển thị trên website */
  @Column({
    name: 'five_star_rate',
    type: 'numeric',
    precision: 5,
    scale: 2,
    nullable: true,
  })
  fiveStarRate: string | null;

  /** Trình độ chuyên khoa: CKI | CKII | BSNT (đã duyệt) */
  @Column({
    name: 'specialty_level',
    type: 'varchar',
    length: 10,
    nullable: true,
  })
  specialtyLevel: string | null;

  @Column({
    name: 'training_institution',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  trainingInstitution: string | null;

  @Column({ name: 'graduation_year', type: 'integer', nullable: true })
  graduationYear: number | null;

  /** Nhóm chuyên khoa (12 nhóm dùng chung, đã duyệt) */
  @Column({
    name: 'specialty_group',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  specialtyGroup: string | null;

  /** Chuyên khoa sâu, tối đa 3 (đã duyệt) */
  @Column({ name: 'focus_areas', type: 'jsonb', default: () => "'[]'" })
  focusAreas: string[];

  /** Nơi làm việc khác: kiêm nhiệm, ngoài giờ */
  @Column({ name: 'other_workplaces', type: 'jsonb', default: () => "'[]'" })
  otherWorkplaces: {
    name: string;
    role?: string | null;
    schedule?: string | null;
  }[];

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
