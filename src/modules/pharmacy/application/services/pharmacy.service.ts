import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import {
  PharmacyBatchOrmEntity,
  PharmacyDispenseOrmEntity,
  PharmacyMovementOrmEntity,
  PharmacyWarehouseOrmEntity,
} from '../../infrastructure/database/pharmacy.entities';
import {
  AdjustBatchDto,
  CreateDispenseDto,
  CreateWarehouseDto,
  ImportBatchDto,
} from '../dtos/pharmacy.dto';
import { allocateFefoBatches } from '../../domain/policies/fefo.policy';
import {
  nextSequenceCode,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';
import { MedicationOrmEntity } from '../../../medical/infrastructure/database/medication.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { PrescriptionOrmEntity } from '../../../clinical/infrastructure/database/prescription.entity';

const EXPIRING_SOON_DAYS = 60;

@Injectable()
export class PharmacyService {
  constructor(
    @InjectRepository(PharmacyWarehouseOrmEntity)
    private readonly warehouseRepo: Repository<PharmacyWarehouseOrmEntity>,
    @InjectRepository(PharmacyBatchOrmEntity)
    private readonly batchRepo: Repository<PharmacyBatchOrmEntity>,
    @InjectRepository(PharmacyMovementOrmEntity)
    private readonly movementRepo: Repository<PharmacyMovementOrmEntity>,
    @InjectRepository(PharmacyDispenseOrmEntity)
    private readonly dispenseRepo: Repository<PharmacyDispenseOrmEntity>,
    private readonly dataSource: DataSource,
  ) {}

  async listWarehouses(branchId?: string): Promise<PharmacyWarehouseOrmEntity[]> {
    const existing = await this.warehouseRepo.find({
      where: branchId ? { branchId } : {},
      order: { createdAt: 'ASC' },
    });
    if (existing.length > 0 || !branchId) return existing;

    const branch = await this.dataSource.getRepository(BranchOrmEntity).findOneBy({ id: branchId });
    if (!branch) return [];

    const code = `KHO-${branch.code.replace(/[^A-Z0-9_-]/gi, '').slice(0, 20)}`.toUpperCase();
    const dup = await this.warehouseRepo.findOneBy({ code });
    if (dup) return [dup];
    const created = await this.warehouseRepo.save(
      this.warehouseRepo.create({
        branchId,
        code,
        name: `Nhà thuốc GPP · ${branch.name}`,
        type: 'DISPENSARY',
        isActive: true,
      }),
    );
    return [created];
  }

  async createWarehouse(dto: CreateWarehouseDto): Promise<PharmacyWarehouseOrmEntity> {
    const branch = await this.dataSource.getRepository(BranchOrmEntity).findOneBy({ id: dto.branchId });
    if (!branch) throw new NotFoundException('Không tìm thấy chi nhánh');
    const code = dto.code.trim().toUpperCase();
    const exists = await this.warehouseRepo.findOneBy({ code });
    if (exists) throw new BadRequestException(`Mã kho "${code}" đã tồn tại`);
    return this.warehouseRepo.save(
      this.warehouseRepo.create({
        branchId: dto.branchId,
        code,
        name: dto.name.trim(),
        type: dto.type ?? 'DISPENSARY',
        isActive: true,
      }),
    );
  }

  async getInventory(warehouseId?: string, branchId?: string) {
    let whIds: string[] | null = null;
    if (warehouseId) {
      whIds = [warehouseId];
    } else if (branchId) {
      const whs = await this.listWarehouses(branchId);
      whIds = whs.map((w) => w.id);
    }

    const batches = await this.batchRepo.find({
      where: whIds && whIds.length ? { warehouseId: In(whIds) } : {},
      order: { expiryDate: 'ASC' },
    });
    const medIds = [...new Set(batches.map((b) => b.medicationId))];
    const meds = medIds.length
      ? await this.dataSource.getRepository(MedicationOrmEntity).findBy({ id: In(medIds) })
      : [];
    const medMap = new Map(meds.map((m) => [m.id, m]));

    const today = todayIsoDate();
    const soonDate = new Date(Date.now() + EXPIRING_SOON_DAYS * 86_400_000)
      .toISOString()
      .slice(0, 10);

    const enriched = batches.map((b) => {
      const med = medMap.get(b.medicationId);
      const isExpired = b.expiryDate < today;
      const isExpiringSoon = !isExpired && b.expiryDate <= soonDate;
      const isLowStock = b.quantityOnHand <= b.minStockLevel;
      return {
        ...b,
        medicationCode: med?.code ?? null,
        medicationName: med?.name ?? 'Thuốc',
        activeIngredient: med?.activeIngredient ?? null,
        unit: med?.unit ?? '',
        isExpired,
        isExpiringSoon,
        isLowStock,
      };
    });

    const summary = {
      totalBatches: enriched.length,
      totalUnits: enriched.reduce((s, b) => s + b.quantityOnHand, 0),
      inventoryValue: enriched.reduce((s, b) => s + b.quantityOnHand * b.unitCost, 0),
      expiringSoonCount: enriched.filter((b) => b.isExpiringSoon && b.quantityOnHand > 0).length,
      expiredCount: enriched.filter((b) => b.isExpired && b.quantityOnHand > 0).length,
      lowStockCount: enriched.filter((b) => b.isLowStock).length,
    };

    return { summary, batches: enriched };
  }

  async importBatch(userId: string, dto: ImportBatchDto) {
    const wh = await this.warehouseRepo.findOneBy({ id: dto.warehouseId });
    if (!wh) throw new NotFoundException('Không tìm thấy kho dược');
    const med = await this.dataSource.getRepository(MedicationOrmEntity).findOneBy({ id: dto.medicationId });
    if (!med) throw new NotFoundException('Không tìm thấy thuốc trong danh mục');

    const batchNo = dto.batchNumber.trim().toUpperCase();
    const expiryDate = dto.expiryDate.slice(0, 10);

    return this.dataSource.transaction(async (manager) => {
      const bRepo = manager.getRepository(PharmacyBatchOrmEntity);
      let batch = await bRepo.findOne({
        where: {
          warehouseId: dto.warehouseId,
          medicationId: dto.medicationId,
          batchNumber: batchNo,
        },
      });
      if (batch) {
        batch.quantityOnHand += dto.quantity;
        batch.expiryDate = expiryDate;
        batch.unitCost = dto.unitCost;
        batch.sellingPrice = dto.sellingPrice;
        if (dto.minStockLevel !== undefined) batch.minStockLevel = dto.minStockLevel;
        if (dto.supplierName !== undefined) batch.supplierName = dto.supplierName;
      } else {
        batch = bRepo.create({
          warehouseId: dto.warehouseId,
          medicationId: dto.medicationId,
          batchNumber: batchNo,
          expiryDate,
          unitCost: dto.unitCost,
          sellingPrice: dto.sellingPrice,
          quantityOnHand: dto.quantity,
          minStockLevel: dto.minStockLevel ?? 10,
          supplierName: dto.supplierName?.trim() || null,
        });
      }
      const savedBatch = await bRepo.save(batch);

      const prefix = `NK${toShortDate(todayIsoDate())}-`;
      const movementCode = await nextSequenceCode(manager, PharmacyMovementOrmEntity, 'movementCode', prefix);
      const movement = await manager.getRepository(PharmacyMovementOrmEntity).save(
        manager.getRepository(PharmacyMovementOrmEntity).create({
          movementCode,
          warehouseId: dto.warehouseId,
          batchId: savedBatch.id,
          medicationId: dto.medicationId,
          type: 'IMPORT',
          quantity: dto.quantity,
          unitPrice: dto.unitCost,
          referenceType: 'MANUAL',
          referenceId: null,
          patientId: null,
          note: dto.note?.trim() || `Nhập lô ${batchNo}`,
          performedBy: userId,
        }),
      );

      return { batch: savedBatch, movement };
    });
  }

  async adjustBatch(userId: string, dto: AdjustBatchDto) {
    if (dto.quantityDelta === 0) {
      throw new BadRequestException('Số lượng điều chỉnh phải khác 0');
    }
    return this.dataSource.transaction(async (manager) => {
      const bRepo = manager.getRepository(PharmacyBatchOrmEntity);
      const batch = await bRepo.findOneBy({ id: dto.batchId });
      if (!batch) throw new NotFoundException('Không tìm thấy lô thuốc');
      const nextQty = batch.quantityOnHand + dto.quantityDelta;
      if (nextQty < 0) {
        throw new BadRequestException(`Không thể điều chỉnh âm tồn kho (hiện còn ${batch.quantityOnHand})`);
      }
      batch.quantityOnHand = nextQty;
      const saved = await bRepo.save(batch);

      const prefix = `DC${toShortDate(todayIsoDate())}-`;
      const movementCode = await nextSequenceCode(manager, PharmacyMovementOrmEntity, 'movementCode', prefix);
      const movement = await manager.getRepository(PharmacyMovementOrmEntity).save(
        manager.getRepository(PharmacyMovementOrmEntity).create({
          movementCode,
          warehouseId: batch.warehouseId,
          batchId: batch.id,
          medicationId: batch.medicationId,
          type: dto.quantityDelta > 0 ? 'RETURN' : 'ADJUST',
          quantity: dto.quantityDelta,
          unitPrice: batch.unitCost,
          referenceType: 'MANUAL',
          referenceId: null,
          patientId: null,
          note: dto.note.trim(),
          performedBy: userId,
        }),
      );
      return { batch: saved, movement };
    });
  }

  async dispenseFefo(userId: string, dto: CreateDispenseDto) {
    if (!dto.items.length) {
      throw new BadRequestException('Cần ít nhất 1 thuốc để xuất cấp phát');
    }
    const wh = await this.warehouseRepo.findOneBy({ id: dto.warehouseId });
    if (!wh) throw new NotFoundException('Không tìm thấy kho dược');
    const patient = await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id: dto.patientId });
    if (!patient) throw new NotFoundException('Không tìm thấy hồ sơ bệnh nhân');

    if (dto.prescriptionId) {
      const already = await this.dispenseRepo.findOneBy({ prescriptionId: dto.prescriptionId });
      if (already) throw new BadRequestException('Đơn thuốc này đã được cấp phát trước đó');
    }

    const today = todayIsoDate();
    return this.dataSource.transaction(async (manager) => {
      const bRepo = manager.getRepository(PharmacyBatchOrmEntity);
      const mRepo = manager.getRepository(PharmacyMovementOrmEntity);
      const dRepo = manager.getRepository(PharmacyDispenseOrmEntity);

      const dispensedLines: any[] = [];
      let totalAmount = 0;

      for (const reqItem of dto.items) {
        const candidates = await bRepo.find({
          where: { warehouseId: wh.id, medicationId: reqItem.medicationId },
          order: { expiryDate: 'ASC' },
        });
        const allocations = allocateFefoBatches(
          candidates,
          reqItem.quantity,
          today,
          reqItem.medicationName || reqItem.medicationId,
        );

        for (const alloc of allocations) {
          const target = candidates.find((c) => c.id === alloc.batchId)!;
          target.quantityOnHand -= alloc.quantity;
          await bRepo.save(target);

          const mvPrefix = `XK${toShortDate(today)}-`;
          const movementCode = await nextSequenceCode(manager, PharmacyMovementOrmEntity, 'movementCode', mvPrefix);
          await mRepo.save(
            mRepo.create({
              movementCode,
              warehouseId: wh.id,
              batchId: target.id,
              medicationId: reqItem.medicationId,
              type: 'DISPENSE',
              quantity: -alloc.quantity,
              unitPrice: alloc.unitPrice,
              referenceType: dto.prescriptionId ? 'PRESCRIPTION' : 'MANUAL',
              referenceId: dto.prescriptionId ?? null,
              patientId: patient.id,
              note: `Cấp phát lô ${alloc.batchNumber} (HSD ${alloc.expiryDate})`,
              performedBy: userId,
            }),
          );

          totalAmount += alloc.lineTotal;
          dispensedLines.push({
            medicationId: reqItem.medicationId,
            medicationName: reqItem.medicationName || null,
            ...alloc,
          });
        }
      }

      const dPrefix = `CP${toShortDate(today)}-`;
      const dispenseCode = await nextSequenceCode(manager, PharmacyDispenseOrmEntity, 'dispenseCode', dPrefix);
      return dRepo.save(
        dRepo.create({
          dispenseCode,
          branchId: wh.branchId,
          warehouseId: wh.id,
          prescriptionId: dto.prescriptionId ?? null,
          visitId: dto.visitId ?? null,
          patientId: patient.id,
          patientName: patient.fullName,
          items: dispensedLines,
          totalAmount,
          status: 'DISPENSED',
          dispensedBy: userId,
          dispensedAt: new Date(),
          note: dto.note?.trim() || null,
        }),
      );
    });
  }

  async listPendingPrescriptions(branchId?: string) {
    const qb = this.dataSource
      .getRepository(PrescriptionOrmEntity)
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.items', 'items')
      .leftJoinAndSelect('p.patient', 'patient')
      .leftJoinAndSelect('p.visit', 'visit')
      .leftJoinAndSelect('p.doctor', 'doctor')
      .orderBy('p.createdAt', 'DESC')
      .take(60);
    if (branchId) {
      qb.where('visit.branchId = :branchId', { branchId });
    }
    const prescriptions = await qb.getMany();
    if (!prescriptions.length) return [];

    const dispensed = await this.dispenseRepo.find({
      where: { prescriptionId: In(prescriptions.map((p) => p.id)) },
    });
    const dispensedSet = new Set(dispensed.map((d) => d.prescriptionId));

    return prescriptions.map((p) => ({
      id: p.id,
      visitId: p.visitId,
      visitCode: p.visit?.visitCode ?? null,
      branchId: p.visit?.branchId ?? null,
      patientId: p.patientId,
      patientName: p.patient?.fullName ?? '',
      patientCode: p.patient?.patientCode ?? null,
      doctorName: p.doctor?.fullName ?? null,
      note: p.note,
      createdAt: p.createdAt,
      isDispensed: dispensedSet.has(p.id),
      items: (p.items || []).map((i) => ({
        id: i.id,
        medicationId: i.medicationId,
        medicationName: i.medicationName,
        unit: i.unit,
        quantity: Number(i.quantity) || 1,
        dosage: i.dosage,
      })),
    }));
  }

  async listMovements(warehouseId?: string) {
    const rows = await this.movementRepo.find({
      where: warehouseId ? { warehouseId } : {},
      order: { createdAt: 'DESC' },
      take: 150,
    });
    const medIds = [...new Set(rows.map((r) => r.medicationId))];
    const meds = medIds.length
      ? await this.dataSource.getRepository(MedicationOrmEntity).findBy({ id: In(medIds) })
      : [];
    const medMap = new Map(meds.map((m) => [m.id, m.name]));
    return rows.map((r) => ({ ...r, medicationName: medMap.get(r.medicationId) ?? null }));
  }

  async listDispenses(branchId?: string) {
    return this.dispenseRepo.find({
      where: branchId ? { branchId } : {},
      order: { createdAt: 'DESC' },
      take: 100,
    });
  }
}
