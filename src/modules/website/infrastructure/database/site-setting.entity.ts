import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

/** Cấu hình nội dung website theo khóa (liên hệ, giới thiệu, lịch sử, lãnh đạo, pháp lý). */
@Entity({ name: 'site_settings' })
export class SiteSettingOrmEntity {
  @PrimaryColumn({ type: 'varchar', length: 50 })
  key: string;

  @Column({ type: 'jsonb' })
  value: unknown;

  @Column({ name: 'updated_by', type: 'uuid', nullable: true })
  updatedBy: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
