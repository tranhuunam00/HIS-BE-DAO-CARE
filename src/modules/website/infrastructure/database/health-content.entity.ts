import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';

import type {
  ContentBlock,
  ContentStep,
} from '../../domain/entities/website.models';

/**
 * Nội dung công khai do đội y khoa/vận hành biên soạn (Thư viện, Hỏi đáp, Hướng dẫn, Chính sách,
 * Quy trình chất lượng, Nhóm dịch vụ). kind quyết định trường nào được dùng.
 */
@Entity({ name: 'health_contents' })
export class HealthContentOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 30 })
  kind: string;

  @Column({ type: 'varchar', length: 120, unique: true })
  slug: string;

  @Column({ type: 'varchar', length: 255 })
  title: string;

  @Column({ type: 'text', nullable: true })
  summary: string | null;

  /** Chủ đề hiển thị (vd Bệnh mạn tính, Nhi khoa) */
  @Column({ type: 'varchar', length: 80, nullable: true })
  topic: string | null;

  /** Chủ đề dùng cho bộ lọc nếu khác topic (vd Chuyển hóa → lọc ở Bệnh mạn tính) */
  @Column({ name: 'filter_topic', type: 'varchar', length: 80, nullable: true })
  filterTopic: string | null;

  /** Nhãn ngắn (vd Tim mạch, HD-01, mã quy trình) */
  @Column({ type: 'varchar', length: 80, nullable: true })
  tag: string | null;

  /** Mùa: nhãn tháng (vd "Tháng 12 – 2") */
  @Column({ type: 'varchar', length: 60, nullable: true })
  months: string | null;

  /** Mùa: các tháng thuộc mùa để tô "Đang vào mùa" */
  @Column({ name: 'month_numbers', type: 'jsonb', default: () => "'[]'" })
  monthNumbers: number[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  bullets: string[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  steps: ContentStep[];

  @Column({ type: 'jsonb', default: () => "'[]'" })
  body: ContentBlock[];

  @Column({ type: 'jsonb', default: () => "'{}'" })
  meta: Record<string, unknown>;

  @Column({ name: 'reading_minutes', type: 'integer', nullable: true })
  readingMinutes: number | null;

  /** Bác sĩ thẩm định (nhân viên thật) */
  @Column({ name: 'reviewer_staff_id', type: 'uuid', nullable: true })
  reviewerStaffId: string | null;

  @ManyToOne(() => StaffOrmEntity, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'reviewer_staff_id' })
  reviewer: StaffOrmEntity | null;

  @Column({ name: 'is_featured', type: 'boolean', default: false })
  isFeatured: boolean;

  /** Hiện ở mục "Hiểu để phòng bệnh sớm" trên Trang chủ */
  @Column({ name: 'show_on_home', type: 'boolean', default: false })
  showOnHome: boolean;

  @Column({ name: 'sort_order', type: 'integer', default: 0 })
  sortOrder: number;

  @Column({ name: 'is_published', type: 'boolean', default: true })
  isPublished: boolean;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
