import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

/** Gói bác sĩ gia đình theo năm (trang Gói dịch vụ, mục Gói thành viên ở Trang chủ). */
@Entity({ name: 'membership_packages' })
export class MembershipPackageOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 50, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  subtitle: string | null;

  /** Nhãn nhỏ ở chân thẻ (vd "Linh hoạt", "Chăm sóc tại nhà") */
  @Column({ type: 'varchar', length: 60, nullable: true })
  tag: string | null;

  /** Nhãn nổi bật (vd "Phổ biến nhất") */
  @Column({ type: 'varchar', length: 60, nullable: true })
  badge: string | null;

  /** Giá năm cho số thành viên cơ bản (VND). Null = chưa công bố giá, website hiện "Giá theo tư vấn". */
  @Column({
    name: 'price_amount',
    type: 'numeric',
    precision: 14,
    scale: 0,
    nullable: true,
  })
  priceAmount: string | null;

  /** Giá cộng thêm cho mỗi thành viên vượt số cơ bản (VND/năm). */
  @Column({
    name: 'extra_member_price',
    type: 'numeric',
    precision: 14,
    scale: 0,
    nullable: true,
  })
  extraMemberPrice: string | null;

  /** Số thành viên đã tính trong giá cơ bản. */
  @Column({ name: 'base_members', type: 'integer', default: 1 })
  baseMembers: number;

  /** Số hồ sơ thành viên tối đa. */
  @Column({ name: 'max_members', type: 'integer', default: 1 })
  maxMembers: number;

  /** Quyền lợi chính hiển thị trên thẻ gói */
  @Column({ type: 'jsonb', default: () => "'[]'" })
  perks: string[];

  @Column({ name: 'is_featured', type: 'boolean', default: false })
  isFeatured: boolean;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
