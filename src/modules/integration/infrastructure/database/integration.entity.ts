import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryColumn,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'integration_systems', schema: 'his' })
export class IntegrationSystemOrmEntity {
  @PrimaryColumn({ type: 'varchar', length: 30 })
  code: string;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  @Column({ name: 'is_enabled', type: 'boolean', default: false })
  isEnabled: boolean;

  /** Rỗng = mọi chi nhánh. */
  @Column({ name: 'enabled_branch_ids', type: 'jsonb', default: () => "'[]'" })
  enabledBranchIds: string[];

  @Column({ name: 'updated_by_user_id', type: 'uuid', nullable: true })
  updatedByUserId: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'integration_mappings', schema: 'his' })
export class IntegrationMappingOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'system_code', type: 'varchar', length: 30 })
  systemCode: string;

  @Column({ name: 'entity_type', type: 'varchar', length: 30 })
  entityType: string;

  @Column({ name: 'local_id', type: 'uuid' })
  localId: string;

  @Column({ name: 'external_code', type: 'varchar', length: 100 })
  externalCode: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  extra: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'external_orders', schema: 'his' })
export class ExternalOrderOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'system_code', type: 'varchar', length: 30 })
  systemCode: string;

  @Column({ name: 'order_item_id', type: 'uuid' })
  orderItemId: string;

  @Column({ name: 'accession_no', type: 'varchar', length: 100 })
  accessionNo: string;

  @Column({
    name: 'external_case_id',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  externalCaseId: string | null;

  @Column({
    name: 'external_status',
    type: 'varchar',
    length: 30,
    nullable: true,
  })
  externalStatus: string | null;

  @Column({
    name: 'external_status_label',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  externalStatusLabel: string | null;

  @Column({ name: 'result_version', type: 'int', default: 0 })
  resultVersion: number;

  @Column({ name: 'last_launched_by_staff_id', type: 'uuid', nullable: true })
  lastLaunchedByStaffId: string | null;

  @Column({ name: 'last_launched_at', type: 'timestamptz', nullable: true })
  lastLaunchedAt: Date | null;

  @Column({ name: 'last_event_at', type: 'timestamptz', nullable: true })
  lastEventAt: Date | null;

  @Column({ name: 'last_error', type: 'text', nullable: true })
  lastError: string | null;

  @Column({ name: 'cancel_pending', type: 'boolean', default: false })
  cancelPending: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'external_order_results', schema: 'his' })
export class ExternalOrderResultOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'external_order_id', type: 'uuid' })
  externalOrderId: string;

  @Column({ type: 'int' })
  version: number;

  @Column({ name: 'findings_text', type: 'text', nullable: true })
  findingsText: string | null;

  @Column({ type: 'text', nullable: true })
  conclusion: string | null;

  @Column({ type: 'text', nullable: true })
  recommendation: string | null;

  @Column({ type: 'jsonb', nullable: true })
  reader: Record<string, unknown> | null;

  @Column({ name: 'approved_at', type: 'timestamptz', nullable: true })
  approvedAt: Date | null;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  raw: Record<string, unknown>;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'integration_inbound_events', schema: 'his' })
export class IntegrationInboundEventOrmEntity {
  @PrimaryColumn({ name: 'event_id', type: 'varchar', length: 64 })
  eventId: string;

  @Column({ name: 'system_code', type: 'varchar', length: 30 })
  systemCode: string;

  @Column({ type: 'varchar', length: 50 })
  type: string;

  @Column({ type: 'jsonb' })
  payload: Record<string, unknown>;

  @CreateDateColumn({ name: 'received_at', type: 'timestamptz' })
  receivedAt: Date;
}
