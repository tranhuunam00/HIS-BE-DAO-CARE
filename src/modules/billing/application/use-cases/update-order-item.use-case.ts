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

/** Giai đoạn làm dịch vụ: chỉ trong các trạng thái này lượt khám mới tự chuyển theo tiến độ dịch vụ. */
const SERVICE_PHASE_STATUSES: readonly string[] = [
  PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE,
  PATIENT_VISIT_STATUS.PENDING_PAYMENT,
  PATIENT_VISIT_STATUS.WAITING_SERVICE,
  PATIENT_VISIT_STATUS.IN_SERVICE,
  PATIENT_VISIT_STATUS.WAITING_RESULTS,
];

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
      // Đã thực hiện hết (không còn chờ làm/đang làm) nhưng còn dịch vụ chờ trả kết quả
      const allPerformed =
        savedOrder.items.length > 0 &&
        savedOrder.items.every(
          (i) => i.status === ORDER_ITEM_STATUS.COMPLETED || i.status === ORDER_ITEM_STATUS.CANCELLED,
        );
      const visit = await this.visitRepository.findOne({ where: { id: savedOrder.visitId } });
      // Chỉ tự chuyển trạng thái khi lượt khám đang ở giai đoạn làm dịch vụ (không đụng phòng bác sĩ / kết luận)
      if (visit && SERVICE_PHASE_STATUSES.includes(visit.status)) {
        let nextStatus: string | null = null;
        if (allCompleted) {
          nextStatus = PATIENT_VISIT_STATUS.ALL_SERVICES_DONE;
        } else if (allPerformed) {
          nextStatus = PATIENT_VISIT_STATUS.WAITING_RESULTS;
        } else if (
          visit.status === PATIENT_VISIT_STATUS.WAITING_SERVICE &&
          savedOrder.items.some(
            (i) => i.status === ORDER_ITEM_STATUS.IN_PROGRESS || i.status === ORDER_ITEM_STATUS.COMPLETED,
          )
        ) {
          nextStatus = PATIENT_VISIT_STATUS.IN_SERVICE;
        }
        if (nextStatus && nextStatus !== visit.status) {
          visit.status = nextStatus;
          await this.visitRepository.save(visit);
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
