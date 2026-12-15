import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, In } from 'typeorm';
import { IPatientVisitRepository } from '../../domain/repositories/patient-visit.repository.interface';
import { PatientVisit } from '../../domain/entities/patient-visit.model';
import { PatientVisitOrmEntity } from '../database/patient-visit.entity';
import { OrderOrmEntity } from '../../../billing/infrastructure/database/order.entity';
import { OrderItemOrmEntity } from '../../../billing/infrastructure/database/order-item.entity';
import { VISIT_PRIORITY } from '../../../../common/constants/workflow.constants';
import { MedicalRecordOrmEntity } from '../../../clinical/infrastructure/database/medical-record.entity';
import { PrescriptionOrmEntity } from '../../../clinical/infrastructure/database/prescription.entity';
import { MEDICAL_RECORD_STATUS } from '../../../clinical/domain/constants/clinical.constants';

@Injectable()
export class PatientVisitRepository implements IPatientVisitRepository {
  constructor(
    @InjectRepository(PatientVisitOrmEntity)
    private readonly ormRepository: Repository<PatientVisitOrmEntity>,
  ) {}

  private mapToDomain(entity: PatientVisitOrmEntity): PatientVisit {
    const domain = new PatientVisit(
      entity.id,
      entity.visitCode,
      entity.patientId,
      entity.branchId,
      entity.appointmentId,
      entity.currentRoomId,
      entity.currentDoctorId,
      entity.currentNurseId,
      entity.queueNumber,
      entity.priorityLevel,
      entity.queueCode,
      entity.status,
      entity.reason,
      entity.pulse,
      entity.bloodPressure,
      entity.temperature ? parseFloat(entity.temperature as any) : null,
      entity.weight ? parseFloat(entity.weight as any) : null,
      entity.height ? parseFloat(entity.height as any) : null,
      entity.createdAt,
      entity.updatedAt,
      entity.patient,
      entity.branch,
      entity.currentRoom,
      entity.currentDoctor,
      entity.currentNurse,
      entity.spo2 ?? null,
    );
    (domain as any).order = (entity as any).order;
    (domain as any).appointment = entity.appointment;
    (domain as any).medicalRecord = (entity as any).medicalRecord;
    (domain as any).prescription = (entity as any).prescription;
    return domain;
  }

  /** Gắn bệnh án ĐÃ HOÀN TẤT + đơn thuốc để trả chẩn đoán/lời dặn/đơn thuốc cùng lượt khám. */
  private async attachFinalizedClinical(entities: PatientVisitOrmEntity[]): Promise<void> {
    if (entities.length === 0) return;
    const visitIds = entities.map((e) => e.id);
    const records = await this.ormRepository.manager.find(MedicalRecordOrmEntity, {
      where: { visitId: In(visitIds), status: MEDICAL_RECORD_STATUS.FINALIZED },
      relations: { diagnoses: true },
    });
    if (records.length === 0) return;
    const prescriptions = await this.ormRepository.manager.find(PrescriptionOrmEntity, {
      where: { visitId: In(records.map((r) => r.visitId)) },
      relations: { items: true },
    });
    for (const entity of entities) {
      const record = records.find((r) => r.visitId === entity.id);
      if (!record) continue;
      (entity as any).medicalRecord = record;
      (entity as any).prescription = prescriptions.find((p) => p.visitId === entity.id) ?? null;
    }
  }

  async findAll(filters: {
    branchId?: string;
    branchIds?: string[];
    roomId?: string;
    status?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    doctorId?: string;
    serviceId?: string;
    patientId?: string;
  }): Promise<PatientVisit[]> {
    const query = this.ormRepository.createQueryBuilder('visit')
      .leftJoinAndSelect('visit.patient', 'patient')
      .leftJoinAndSelect('visit.currentRoom', 'currentRoom')
      .leftJoinAndSelect('visit.currentDoctor', 'currentDoctor')
      .leftJoinAndSelect('visit.currentNurse', 'currentNurse')
      .leftJoinAndSelect('visit.branch', 'branch')
      .leftJoinAndSelect('visit.appointment', 'appointment')
      .leftJoinAndSelect('appointment.service', 'appointmentService')
      .leftJoinAndSelect('appointment.doctor', 'appointmentDoctor')
      .leftJoin(OrderOrmEntity, 'doctorOrder', 'doctorOrder.visitId = visit.id')
      .leftJoin(OrderItemOrmEntity, 'doctorItem', 'doctorItem.orderId = doctorOrder.id')
      .distinct(true);

    if (filters.patientId) {
      query.andWhere('visit.patientId = :patientId', { patientId: filters.patientId });
    }
    if (filters.branchId) {
      query.andWhere('visit.branchId = :branchId', { branchId: filters.branchId });
    }
    if (filters.branchIds) {
      if (filters.branchIds.length === 0) return [];
      query.andWhere('visit.branchId IN (:...branchIds)', { branchIds: filters.branchIds });
    }
    if (filters.roomId) {
      query.andWhere('visit.currentRoomId = :roomId', { roomId: filters.roomId });
    }
    if (filters.status) {
      query.andWhere('visit.status = :status', { status: filters.status });
    }
    if (filters.date) {
      // Compare only date part of createdAt
      query.andWhere('DATE(visit.createdAt) = :date', { date: filters.date });
    }
    if (filters.startDate) {
      query.andWhere('DATE(visit.createdAt) >= :startDate', { startDate: filters.startDate });
    }
    if (filters.endDate) {
      query.andWhere('DATE(visit.createdAt) <= :endDate', { endDate: filters.endDate });
    }
    if (filters.doctorId) {
      query.andWhere(
        '(visit.currentDoctorId = :doctorId OR doctorItem.performedById = :doctorId)',
        { doctorId: filters.doctorId },
      );
    }
    if (filters.serviceId) {
      query.andWhere('doctorItem.serviceId = :serviceId', { serviceId: filters.serviceId });
    }

    query.orderBy('visit.queueNumber', 'ASC');

    const entities = await query.getMany();
    if (entities.length > 0) {
      const visitIds = entities.map((e) => e.id);
      const orders = await this.ormRepository.manager.find(OrderOrmEntity, {
        where: { visitId: In(visitIds) },
        relations: { items: { service: true, performedBy: true } },
      });
      for (const entity of entities) {
        const order = orders.find((o) => o.visitId === entity.id);
        if (order) {
          (entity as any).order = order;
        }
      }
      await this.attachFinalizedClinical(entities);
    }
    return entities.map((e) => this.mapToDomain(e));
  }

  async findById(id: string): Promise<PatientVisit | null> {
    const entity = await this.ormRepository.findOne({
      where: { id },
      relations: { patient: true, currentRoom: true, currentDoctor: true, currentNurse: true, branch: true },
    });
    if (!entity) return null;
    await this.attachFinalizedClinical([entity]);
    return this.mapToDomain(entity);
  }

  async findByCode(code: string): Promise<PatientVisit | null> {
    const entity = await this.ormRepository.findOne({
      where: { visitCode: code },
      relations: { patient: true, currentRoom: true, currentDoctor: true, currentNurse: true, branch: true },
    });
    return entity ? this.mapToDomain(entity) : null;
  }

  async save(visit: Omit<PatientVisit, 'id'> & { id?: string }): Promise<PatientVisit> {
    const payload: any = { ...visit };
    delete payload.currentRoom;
    delete payload.currentDoctor;
    delete payload.currentNurse;
    delete payload.patient;
    delete payload.branch;
    const entity = this.ormRepository.create(payload);
    const saved = (await this.ormRepository.save(entity as any)) as PatientVisitOrmEntity;
    if (saved?.id) {
      const reloaded = await this.findById(saved.id);
      if (reloaded) return reloaded;
    }
    return this.mapToDomain(saved);
  }

  async getNextQueueNumber(branchId: string, date: string): Promise<number> {
    // Count how many visits in the branch on date
    const count = await this.ormRepository.createQueryBuilder('visit')
      .where('visit.branchId = :branchId', { branchId })
      .andWhere('DATE(visit.createdAt) = :date', { date })
      .getCount();
    return count + 1;
  }

  async getNextQueueCode(branchId: string, date: string, priorityLevel: string): Promise<string> {
    const count = await this.ormRepository.createQueryBuilder('visit')
      .where('visit.branchId = :branchId', { branchId })
      .andWhere('DATE(visit.createdAt) = :date', { date })
      .andWhere('visit.priorityLevel = :priorityLevel', { priorityLevel })
      .getCount();
    const nextNum = (count + 1).toString().padStart(3, '0');
    const prefix = priorityLevel === VISIT_PRIORITY.EMERGENCY ? 'E' : priorityLevel === VISIT_PRIORITY.PRIORITY ? 'P' : 'W';
    return `${prefix}${nextNum}`;
  }

  async countAll(): Promise<number> {
    return await this.ormRepository.count();
  }
}
