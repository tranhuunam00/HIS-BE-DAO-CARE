import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { IOrderRepository } from '../../domain/repositories/order.repository.interface';
import { Order } from '../../domain/entities/order.model';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { OrderOrmEntity } from '../../infrastructure/database/order.entity';
import { OrderResponseDto } from '../dtos/order.dto';
import { CODE_PREFIX, ORDER_STATUS } from '../../../../common/constants/workflow.constants';
import { VISIT_TERMINAL_STATUSES } from '../../../../common/constants/workflow.constants';
import {
  acquireTransactionLock,
  nextSequenceCode,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';

export const IOrderRepositoryToken = 'IOrderRepository';

export const ORDER_BY_VISIT_MESSAGES = {
  ORDER_NOT_FOUND: 'Lượt khám chưa có đơn dịch vụ. Gọi POST /orders/by-visit/:visitId để tạo.',
  VISIT_NOT_FOUND: 'Không tìm thấy lượt khám',
  VISIT_CLOSED: 'Lượt khám đã kết thúc hoặc đã hủy, không thể tạo đơn dịch vụ',
} as const;

export function mapOrderToDto(order: Order): OrderResponseDto {
    return {
      id: order.id,
      orderCode: order.orderCode,
      visitId: order.visitId,
      patientId: order.patientId,
      status: order.status,
      totalAmount: order.totalAmount,
      createdAt: order.createdAt!,
      updatedAt: order.updatedAt!,
      visit: order.visit,
      patient: order.patient,
      items: order.items?.map(item => ({
        id: item.id,
        orderId: item.orderId,
        serviceId: item.serviceId,
        quantity: item.quantity,
        price: item.price,
        status: item.status,
        isPaid: item.isPaid ?? false,
        resultNotes: item.resultNotes,
        resultStatus: item.resultStatus,
        performedById: item.performedById,
        performedBy: item.performedBy,
        createdAt: item.createdAt!,
        updatedAt: item.updatedAt!,
        service: item.service,
      })),
    };
}

/** Chỉ đọc: không còn tự tạo đơn trong GET (đơn được tạo lúc check-in). */
@Injectable()
export class GetOrderByVisitUseCase {
  constructor(
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
  ) {}

  async execute(visitId: string): Promise<OrderResponseDto> {
    const order = await this.orderRepository.findByVisitId(visitId);
    if (!order) {
      throw new NotFoundException(ORDER_BY_VISIT_MESSAGES.ORDER_NOT_FOUND);
    }
    return mapOrderToDto(order);
  }
}

/**
 * Đảm bảo lượt khám có đơn dịch vụ (idempotent) — dùng cho lượt khám cũ tạo trước khi
 * check-in tự tạo đơn. Khóa theo lượt khám để không sinh 2 đơn khi gọi đồng thời.
 */
@Injectable()
export class EnsureOrderForVisitUseCase {
  constructor(
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
    private readonly dataSource: DataSource,
  ) {}

  async execute(visitId: string): Promise<OrderResponseDto> {
    await this.dataSource.transaction(async (manager) => {
      await acquireTransactionLock(manager, `order:visit:${visitId}`);
      const existing = await manager.findOne(OrderOrmEntity, { where: { visitId } });
      if (existing) return;

      const visit = await manager.findOne(PatientVisitOrmEntity, { where: { id: visitId } });
      if (!visit) {
        throw new NotFoundException(ORDER_BY_VISIT_MESSAGES.VISIT_NOT_FOUND);
      }
      if (VISIT_TERMINAL_STATUSES.includes(visit.status)) {
        throw new ConflictException(ORDER_BY_VISIT_MESSAGES.VISIT_CLOSED);
      }
      const orderCode = await nextSequenceCode(
        manager,
        OrderOrmEntity,
        'orderCode',
        `${CODE_PREFIX.ORDER}${toShortDate(todayIsoDate())}-`,
      );
      await manager.save(
        manager.create(OrderOrmEntity, {
          orderCode,
          visitId,
          patientId: visit.patientId,
          status: ORDER_STATUS.PENDING,
          totalAmount: 0,
        }),
      );
    });

    const order = await this.orderRepository.findByVisitId(visitId);
    if (!order) {
      throw new NotFoundException(ORDER_BY_VISIT_MESSAGES.ORDER_NOT_FOUND);
    }
    return mapOrderToDto(order);
  }
}
