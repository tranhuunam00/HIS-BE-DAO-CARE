import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { MembershipPackageOrmEntity } from './membership-package.entity';

/**
 * Đăng ký gói thành viên từ website/app. Khi chuyển ACTIVE, hộ được tính vào
 * "Hộ đang phụ trách" của bác sĩ được chọn.
 */
@Entity({ name: 'membership_registrations' })
export class MembershipRegistrationOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30, unique: true })
  code: string;

  @Column({ name: 'package_id', type: 'uuid' })
  packageId: string;

  @ManyToOne(() => MembershipPackageOrmEntity, { onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'package_id' })
  package: MembershipPackageOrmEntity;

  @Column({ name: 'doctor_id', type: 'uuid', nullable: true })
  doctorId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'doctor_id' })
  doctor: StaffOrmEntity | null;

  @Column({ name: 'branch_id', type: 'uuid', nullable: true })
  branchId: string | null;

  @ManyToOne(() => BranchOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'branch_id' })
  branch: BranchOrmEntity | null;

  @Column({ name: 'member_count', type: 'integer', default: 1 })
  memberCount: number;

  @Column({ name: 'full_name', type: 'varchar', length: 150 })
  fullName: string;

  @Column({ type: 'varchar', length: 20 })
  phone: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Tài khoản bệnh nhân đăng ký (nếu đã đăng nhập) */
  @Column({ name: 'user_id', type: 'uuid', nullable: true })
  userId: string | null;

  @Column({ name: 'household_id', type: 'uuid', nullable: true })
  householdId: string | null;

  @Column({
    name: 'payment_method',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  paymentMethod: string | null;

  /** Giá năm tại thời điểm đăng ký (VND), null nếu gói chưa công bố giá */
  @Column({
    name: 'quoted_amount',
    type: 'numeric',
    precision: 14,
    scale: 0,
    nullable: true,
  })
  quotedAmount: string | null;

  @Column({ type: 'varchar', length: 20 })
  status: string;

  @Column({ name: 'handled_by', type: 'uuid', nullable: true })
  handledBy: string | null;

  @Column({ name: 'staff_note', type: 'text', nullable: true })
  staffNote: string | null;

  @Column({ name: 'activated_at', type: 'timestamp', nullable: true })
  activatedAt: Date | null;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
