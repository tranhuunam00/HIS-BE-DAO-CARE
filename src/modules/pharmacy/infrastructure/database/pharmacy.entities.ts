import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

const numeric = {
  to: (v: number | null | undefined) => v,
  from: (v: string | null) => (v === null || v === undefined ? 0 : Number(v)),
};

@Entity({ name: 'pharmacy_warehouses', schema: 'his' })
@Index('IDX_pharmacy_warehouses_branch', ['branchId'])
export class PharmacyWarehouseOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @Column({ type: 'varchar', length: 40, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'varchar', length: 20, default: 'DISPENSARY' })
  type: string; // 'MAIN' | 'DISPENSARY'

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'pharmacy_batches', schema: 'his' })
@Index('IDX_pharmacy_batches_med_exp', ['medicationId', 'expiryDate'])
export class PharmacyBatchOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @ManyToOne(() => PharmacyWarehouseOrmEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'warehouse_id' })
  warehouse: PharmacyWarehouseOrmEntity;

  @Column({ name: 'medication_id', type: 'uuid' })
  medicationId: string;

  @Column({ name: 'batch_number', type: 'varchar', length: 80 })
  batchNumber: string;

  @Column({ name: 'expiry_date', type: 'date' })
  expiryDate: string;

  @Column({ name: 'unit_cost', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  unitCost: number;

  @Column({ name: 'selling_price', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  sellingPrice: number;

  @Column({ name: 'quantity_on_hand', type: 'integer', default: 0 })
  quantityOnHand: number;

  @Column({ name: 'min_stock_level', type: 'integer', default: 10 })
  minStockLevel: number;

  @Column({ name: 'supplier_name', type: 'varchar', length: 200, nullable: true })
  supplierName: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}

@Entity({ name: 'pharmacy_movements', schema: 'his' })
export class PharmacyMovementOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'movement_code', type: 'varchar', length: 40, unique: true })
  movementCode: string;

  @Column({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @Column({ name: 'batch_id', type: 'uuid' })
  batchId: string;

  @Column({ name: 'medication_id', type: 'uuid' })
  medicationId: string;

  @Column({ type: 'varchar', length: 20 })
  type: string; // 'IMPORT' | 'DISPENSE' | 'ADJUST' | 'RETURN'

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ name: 'unit_price', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  unitPrice: number;

  @Column({ name: 'reference_type', type: 'varchar', length: 30, nullable: true })
  referenceType: string | null;

  @Column({ name: 'reference_id', type: 'uuid', nullable: true })
  referenceId: string | null;

  @Column({ name: 'patient_id', type: 'uuid', nullable: true })
  patientId: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ name: 'performed_by', type: 'uuid' })
  performedBy: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}

@Entity({ name: 'pharmacy_dispenses', schema: 'his' })
@Index('IDX_pharmacy_dispenses_prescription', ['prescriptionId'])
export class PharmacyDispenseOrmEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'dispense_code', type: 'varchar', length: 40, unique: true })
  dispenseCode: string;

  @Column({ name: 'branch_id', type: 'uuid' })
  branchId: string;

  @Column({ name: 'warehouse_id', type: 'uuid' })
  warehouseId: string;

  @Column({ name: 'prescription_id', type: 'uuid', nullable: true })
  prescriptionId: string | null;

  @Column({ name: 'visit_id', type: 'uuid', nullable: true })
  visitId: string | null;

  @Column({ name: 'patient_id', type: 'uuid' })
  patientId: string;

  @Column({ name: 'patient_name', type: 'varchar', length: 150 })
  patientName: string;

  @Column({ type: 'jsonb', default: () => "'[]'" })
  items: any[];

  @Column({ name: 'total_amount', type: 'numeric', precision: 14, scale: 2, default: 0, transformer: numeric })
  totalAmount: number;

  @Column({ type: 'varchar', length: 20, default: 'DISPENSED' })
  status: string;

  @Column({ name: 'dispensed_by', type: 'uuid', nullable: true })
  dispensedBy: string | null;

  @Column({ name: 'dispensed_at', type: 'timestamptz', nullable: true })
  dispensedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
