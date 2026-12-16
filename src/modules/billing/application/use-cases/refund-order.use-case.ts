import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { OrderOrmEntity } from '../../infrastructure/database/order.entity';
import { PaymentOrmEntity } from '../../infrastructure/database/payment.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { RefundOrderDto, OrderResponseDto } from '../dtos/order.dto';
import {
  CODE_PREFIX,
  ORDER_ITEM_STATUS,
  ORDER_STATUS,
  PATIENT_VISIT_STATUS,
  PAYMENT_STATUS,
  SERVICE_CATEGORY,
} from '../../../../common/constants/workflow.constants';
import { nextSequenceCode, todayIsoDate, toShortDate } from '../../../../common/database/sequence.helpers';
import { MedicalRecordOrmEntity } from '../../../clinical/infrastructure/database/medical-record.entity';

/** Lượt khám ở các trạng thái này nghĩa là bác sĩ đã nhận khám: tiền khám đã sử dụng, không hoàn. */
export const EXAM_STARTED_VISIT_STATUSES: string[] = [
  PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM,
  PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE,
  PATIENT_VISIT_STATUS.WAITING_SERVICE,
  PATIENT_VISIT_STATUS.IN_SERVICE,
  PATIENT_VISIT_STATUS.ALL_SERVICES_DONE,
  PATIENT_VISIT_STATUS.WAITING_RESULTS,
  PATIENT_VISIT_STATUS.WAITING_CONCLUSION,
  PATIENT_VISIT_STATUS.IN_CONCLUSION,
  PATIENT_VISIT_STATUS.COMPLETED,
];

@Injectable()
export class RefundOrderUseCase {
  constructor(private readonly dataSource: DataSource) {}

  async execute(orderId: string, dto: RefundOrderDto): Promise<OrderResponseDto> {
    const requestedIds = Array.from(new Set(dto.itemIds || []));
    if (requestedIds.length === 0) {
      throw new BadRequestException('Vui lòng chọn ít nhất một dịch vụ cần hoàn tiền');
    }

    return await this.dataSource.transaction(async (manager) => {
      // 1. Lock the order row first so concurrent payment/refund calls serialize cleanly
      const lockedOrder = await manager.findOne(OrderOrmEntity, {
        where: { id: orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!lockedOrder) {
        throw new NotFoundException('Không tìm thấy đơn dịch vụ');
      }

      const order = await manager.findOneOrFail(OrderOrmEntity, {
        where: { id: orderId },
        relations: { visit: true, patient: true, items: { service: true } },
      });

      // 2. Only paid orders can be refunded
      if (order.status !== ORDER_STATUS.PAID) {
        throw new BadRequestException('Chỉ có thể hoàn tiền cho hóa đơn đã thanh toán');
      }

      // 3. Match items to refund
      const itemsToRefund = order.items.filter((item) => requestedIds.includes(item.id));
      if (itemsToRefund.length !== requestedIds.length) {
        throw new BadRequestException('Một số dịch vụ hoàn tiền không tồn tại trong đơn này');
      }

      // 4. Validate clinical status of items (must be PENDING)
      for (const item of itemsToRefund) {
        if (item.status === ORDER_ITEM_STATUS.COMPLETED) {
          throw new BadRequestException(
            `Không thể hoàn tiền dịch vụ ${item.service?.name || ''} do đã thực hiện`,
          );
        }
        if (item.status === ORDER_ITEM_STATUS.IN_PROGRESS) {
          throw new BadRequestException(
            `Không thể hoàn tiền dịch vụ ${item.service?.name || ''} do đang thực hiện`,
          );
        }
        if (item.status === ORDER_ITEM_STATUS.CANCELLED) {
          throw new BadRequestException(
            `Dịch vụ ${item.service?.name || ''} đã được hủy/hoàn tiền trước đó`,
          );
        }
        // Chỉ hoàn số tiền đã thực thu
        if (!item.isPaid) {
          throw new BadRequestException(
            `Dịch vụ ${item.service?.name || ''} chưa được thu tiền, không có gì để hoàn`,
          );
        }
      }

      // Tiền khám: mục khám ở trạng thái "chờ" tới lúc kết luận, nên phải xét lượt khám.
      // Bác sĩ đã nhận khám (hoặc đã ghi bệnh án) thì dịch vụ khám đã được sử dụng.
      if (itemsToRefund.some((item) => item.service?.category === SERVICE_CATEGORY.EXAMINATION) && order.visitId) {
        const visitNow = await manager.findOne(PatientVisitOrmEntity, { where: { id: order.visitId } });
        const hasRecord = await manager.exists(MedicalRecordOrmEntity, { where: { visitId: order.visitId } });
        if ((visitNow && EXAM_STARTED_VISIT_STATUSES.includes(visitNow.status)) || hasRecord) {
          throw new BadRequestException('Bác sĩ đã khám cho bệnh nhân, không hoàn tiền khám.');
        }
      }

      // 5. Update statuses and calculate total refund amount
      let refundAmount = 0;
      for (const item of itemsToRefund) {
        item.status = ORDER_ITEM_STATUS.CANCELLED;
        refundAmount += Number(item.price) * item.quantity;
        await manager.save(item);
      }

      // 6. Generate sequential payment code atomically for negative payment trace
      const paymentCode = await nextSequenceCode(
        manager,
        PaymentOrmEntity,
        'paymentCode',
        `${CODE_PREFIX.PAYMENT}${toShortDate(todayIsoDate())}-`,
      );

      // 7. Save negative payment transaction
      const refundPayment = manager.create(PaymentOrmEntity, {
        id: randomUUID(),
        paymentCode,
        orderId,
        amount: -refundAmount,
        paymentMethod: dto.paymentMethod,
        status: PAYMENT_STATUS.SUCCESS,
      });
      await manager.save(refundPayment);

      // 8. Subtract refund from order total amount
      order.totalAmount = Number(order.totalAmount) - refundAmount;

      // 9. Update order status if all items are cancelled
      const allCancelled = order.items.every((item) => item.status === ORDER_ITEM_STATUS.CANCELLED);
      if (allCancelled) {
        order.status = ORDER_STATUS.CANCELLED;

        // Also revert visit status to CANCELLED if the entire visit's services are cancelled
        if (order.visitId) {
          const visit = await manager.findOne(PatientVisitOrmEntity, {
            where: { id: order.visitId },
          });
          if (visit) {
            visit.status = PATIENT_VISIT_STATUS.CANCELLED;
            await manager.save(visit);
          }
        }
      }

      await manager.save(order);

      // Re-fetch clean copy with relations
      const updatedOrder = await manager.findOneOrFail(OrderOrmEntity, {
        where: { id: orderId },
        relations: { visit: true, patient: true, items: { service: true } },
      });

      return {
        id: updatedOrder.id,
        orderCode: updatedOrder.orderCode,
        visitId: updatedOrder.visitId,
        patientId: updatedOrder.patientId,
        status: updatedOrder.status,
        totalAmount: Number(updatedOrder.totalAmount),
        createdAt: updatedOrder.createdAt,
        updatedAt: updatedOrder.updatedAt,
        visit: updatedOrder.visit,
        patient: updatedOrder.patient,
        items: updatedOrder.items.map((item) => ({
          id: item.id,
          orderId: item.orderId,
          serviceId: item.serviceId,
          quantity: item.quantity,
          price: Number(item.price),
          status: item.status,
          isPaid: item.isPaid ?? false,
          resultNotes: item.resultNotes,
          resultStatus: item.resultStatus,
          performedById: item.performedById,
          performedBy: item.performedBy,
          createdAt: item.createdAt,
          updatedAt: item.updatedAt,
          service: item.service,
        })),
      };
    });
  }
}
