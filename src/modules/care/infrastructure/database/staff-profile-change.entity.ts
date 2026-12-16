import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';

/** Nhật ký thay đổi hồ sơ cá nhân nhân viên; mục 02/04/05 chờ Nhân sự duyệt. */
@Entity({ name: 'staff_profile_changes' })
@Index('IDX_staff_profile_changes_staff', ['staffId', 'requestedAt'])
export class StaffProfileChangeOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'staff_id', type: 'uuid' })
  staffId: string;

  @ManyToOne(() => StaffOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'staff_id' })
  staff: StaffOrmEntity;

  /** ACADEMIC | SPECIALTY | LICENSE | SELF */
  @Column({ type: 'varchar', length: 20 })
  section: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  /** Giá trị trước khi đổi (để Nhân sự so sánh) */
  @Column({ type: 'jsonb', nullable: true })
  previous: Record<string, unknown> | null;

  /** PENDING | APPROVED | REJECTED | CANCELLED */
  @Column({ type: 'varchar', length: 12, default: 'PENDING' })
  status: string;

  @CreateDateColumn({ name: 'requested_at' })
  requestedAt: Date;

  @Column({ name: 'reviewed_by_id', type: 'uuid', nullable: true })
  reviewedById: string | null;

  @Column({
    name: 'reviewed_by_name',
    type: 'varchar',
    length: 200,
    nullable: true,
  })
  reviewedByName: string | null;

  @Column({ name: 'reviewed_at', type: 'timestamp', nullable: true })
  reviewedAt: Date | null;

  @Column({ name: 'review_note', type: 'varchar', length: 500, nullable: true })
  reviewNote: string | null;
}
