import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { IOrderRepository } from '../../domain/repositories/order.repository.interface';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { UpdateOrderItemDto, OrderResponseDto } from '../dtos/order.dto';
import {
  ORDER_ITEM_STATUS,
  PATIENT_VISIT_STATUS,
  VISIT_TERMINAL_STATUSES,
} from '../../../../common/constants/workflow.constants';
import { isItemFinished, sumActiveItems } from '../../../../common/domain/visit-status.policy';

export const ORDER_ITEM_MESSAGES = {
  CANCELLED_LOCKED: 'Dịch vụ đã hủy, không thể cập nhật.',
  UNPAID_CANNOT_PERFORM: 'Dịch vụ chưa thanh toán, chưa thể thực hiện hoặc trả kết quả.',
} as const;

/** Trạng thái chỉ được đặt khi dịch vụ đã thu tiền. */
const PAID_ONLY_STATUSES: readonly string[] = [ORDER_ITEM_STATUS.IN_PROGRESS, ORDER_ITEM_STATUS.COMPLETED];

export const IOrderRepositoryToken = 'IOrderRepository';

@Injectable()
export class UpdateOrderItemUseCase {
  constructor(
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
    @InjectRepository(PatientVisitOrmEntity)
    private readonly visitRepository: Repository<PatientVisitOrmEntity>,
  ) {}

  async execute(orderId: string, itemId: string, dto: UpdateOrderItemDto): Promise<OrderResponseDto> {
    const order = await this.orderRepository.findById(orderId);
    if (!order) {
      throw new NotFoundException(`Order with ID ${orderId} not found`);
    }

    const item = order.items?.find((i) => i.id === itemId);
    if (!item) {
      throw new NotFoundException(`OrderItem with ID ${itemId} not found`);
    }

    if (item.status === ORDER_ITEM_STATUS.CANCELLED) {
      throw new BadRequestException(ORDER_ITEM_MESSAGES.CANCELLED_LOCKED);
    }
    if (PAID_ONLY_STATUSES.includes(dto.status) && !item.isPaid) {
      throw new BadRequestException(ORDER_ITEM_MESSAGES.UNPAID_CANNOT_PERFORM);
    }

    // Save updated status
    await this.orderRepository.saveItem({
      ...item,
      status: dto.status,
      resultNotes: dto.resultNotes !== undefined ? dto.resultNotes : item.resultNotes,
      resultStatus: dto.resultStatus !== undefined ? dto.resultStatus : item.resultStatus,
      performedById: dto.performedById !== undefined ? dto.performedById : item.performedById,
    });

    let savedOrder = await this.orderRepository.findById(orderId);

    // Hủy dịch vụ làm thay đổi tổng tiền
    if (savedOrder && dto.status === ORDER_ITEM_STATUS.CANCELLED) {
      savedOrder = await this.orderRepository.save({
        ...savedOrder,
        totalAmount: sumActiveItems(savedOrder.items ?? []),
      });
    }

    // Update patient visit status
    if (savedOrder && savedOrder.items) {
      const allCompleted = savedOrder.items.length > 0 && savedOrder.items.every(isItemFinished);
      const visit = await this.visitRepository.findOne({ where: { id: savedOrder.visitId } });
      const inDoctorRoom =
        visit?.status === PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM ||
        visit?.status === PATIENT_VISIT_STATUS.IN_CONCLUSION;
      if (visit && !VISIT_TERMINAL_STATUSES.includes(visit.status) && !inDoctorRoom) {
        if (allCompleted) {
          if (visit.status !== PATIENT_VISIT_STATUS.ALL_SERVICES_DONE) {
            visit.status = PATIENT_VISIT_STATUS.ALL_SERVICES_DONE;
            await this.visitRepository.save(visit);
          }
        } else {
          const hasActiveService = savedOrder.items.some(
            (i) => i.status === ORDER_ITEM_STATUS.IN_PROGRESS || i.status === ORDER_ITEM_STATUS.COMPLETED,
          );
          if (hasActiveService && visit.status === PATIENT_VISIT_STATUS.WAITING_SERVICE) {
            visit.status = PATIENT_VISIT_STATUS.IN_SERVICE;
            await this.visitRepository.save(visit);
          }
        }
      }
    }

    return {
      id: savedOrder!.id,
      orderCode: savedOrder!.orderCode,
      visitId: savedOrder!.visitId,
      patientId: savedOrder!.patientId,
      status: savedOrder!.status,
      totalAmount: savedOrder!.totalAmount,
      createdAt: savedOrder!.createdAt!,
      updatedAt: savedOrder!.updatedAt!,
      visit: savedOrder!.visit,
      patient: savedOrder!.patient,
      items: savedOrder!.items?.map(i => ({
        id: i.id,
        orderId: i.orderId,
        serviceId: i.serviceId,
        quantity: i.quantity,
        price: i.price,
        status: i.status,
        isPaid: i.isPaid ?? false,
        resultNotes: i.resultNotes,
        resultStatus: i.resultStatus,
        performedById: i.performedById,
        performedBy: i.performedBy,
        createdAt: i.createdAt!,
        updatedAt: i.updatedAt!,
        service: i.service,
      })),
    };
  }
}
