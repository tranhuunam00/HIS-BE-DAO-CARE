import {
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';

/** Thông tin hiển thị công khai của chi nhánh (vùng, địa bàn phục vụ, toạ độ bản đồ). */
@Entity({ name: 'branch_public_profiles' })
export class BranchPublicProfileOrmEntity {
  @PrimaryColumn({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @OneToOne(() => BranchOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'branch_id' })
  branch: BranchOrmEntity;

  @Column({ type: 'varchar', length: 20, nullable: true })
  region: string | null;

  /** Địa bàn phục vụ (vd "Gộp Hải Phòng, Hải Dương") */
  @Column({
    name: 'service_area',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  serviceArea: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  latitude: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  longitude: string | null;

  @UpdateDateColumn({ name: 'updated_at' })
  updatedAt: Date;
}
