import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import type { IPaymentRepository } from '../../domain/repositories/payment.repository.interface';
import { OrderOrmEntity } from '../../infrastructure/database/order.entity';
import { OrderItemOrmEntity } from '../../infrastructure/database/order-item.entity';
import { PaymentOrmEntity } from '../../infrastructure/database/payment.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { CreatePaymentDto, PaymentResponseDto } from '../dtos/payment.dto';
import {
  CODE_PREFIX,
  ORDER_ITEM_STATUS,
  ORDER_STATUS,
  PATIENT_VISIT_STATUS,
  PAYMENT_STATUS,
} from '../../../../common/constants/workflow.constants';
import { nextSequenceCode, todayIsoDate, toShortDate } from '../../../../common/database/sequence.helpers';
import { canCloseAfterExam, hasUnpaidActiveItems, sumOutstanding } from '../../../../common/domain/visit-status.policy';

/** Mọi trạng thái dịch vụ trừ CANCELLED (dịch vụ đã hủy không thu tiền). */
const UNCANCELLED_ITEM_STATUSES = Object.values(ORDER_ITEM_STATUS).filter((s) => s !== ORDER_ITEM_STATUS.CANCELLED);

export const IPaymentRepositoryToken = 'IPaymentRepository';
export const IOrderRepositoryToken = 'IOrderRepository';

/** Sai số làm tròn cho tiền (decimal 15,2). */
const AMOUNT_TOLERANCE = 0.005;

export const PAYMENT_MESSAGES = {
  ORDER_NOT_FOUND: 'Không tìm thấy đơn dịch vụ',
  NOTHING_TO_PAY: 'Đơn không còn dịch vụ nào cần thanh toán',
  AMOUNT_MISMATCH: (outstanding: number) =>
    `Số tiền thanh toán phải đúng bằng số tiền còn phải thu (${outstanding.toLocaleString('vi-VN')}đ)`,
  ORDER_CHANGED: 'Phiếu vừa có thay đổi dịch vụ trong lúc thu tiền, vui lòng tải lại và thu lại.',
} as const;

/**
 * Thu tiền toàn bộ dịch vụ chưa thanh toán của đơn.
 * Chạy trong 1 transaction, khóa dòng đơn để 2 thu ngân bấm cùng lúc không thu trùng.
 * Không hỗ trợ thu một phần: amount phải đúng bằng số còn phải thu.
 */
@Injectable()
export class CreatePaymentUseCase {
  constructor(
    @Inject(IPaymentRepositoryToken)
    private readonly paymentRepository: IPaymentRepository,
    private readonly dataSource: DataSource,
  ) {}

  async execute(dto: CreatePaymentDto): Promise<PaymentResponseDto> {
    const paymentId = await this.dataSource.transaction(async (manager) => {
      const order = await manager.findOne(OrderOrmEntity, {
        where: { id: dto.orderId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!order) {
        throw new NotFoundException(PAYMENT_MESSAGES.ORDER_NOT_FOUND);
      }

      const items = await manager.find(OrderItemOrmEntity, { where: { orderId: dto.orderId } });
      const outstanding = sumOutstanding(items);
      if (outstanding <= 0) {
        throw new BadRequestException(PAYMENT_MESSAGES.NOTHING_TO_PAY);
      }
      if (Math.abs(Number(dto.amount) - outstanding) > AMOUNT_TOLERANCE) {
        throw new BadRequestException(PAYMENT_MESSAGES.AMOUNT_MISMATCH(outstanding));
      }

      const paymentCode = await nextSequenceCode(
        manager,
        PaymentOrmEntity,
        'paymentCode',
        `${CODE_PREFIX.PAYMENT}${toShortDate(todayIsoDate())}-`,
      );
      const payment = await manager.save(
        manager.create(PaymentOrmEntity, {
          paymentCode,
          orderId: dto.orderId,
          amount: outstanding,
          paymentMethod: dto.paymentMethod,
          status: PAYMENT_STATUS.SUCCESS,
        }),
      );

      // Chỉ đánh dấu đã thu đúng những dịch vụ vừa tính tiền. Dịch vụ bác sĩ thêm trong lúc thu
      // (chưa nằm trong số tiền này) phải giữ "chưa thu"; dịch vụ bị xóa/hủy trong lúc thu thì hủy giao dịch.
      const chargedIds = items
        .filter((item) => item.status !== ORDER_ITEM_STATUS.CANCELLED && !item.isPaid)
        .map((item) => item.id);
      const marked = await manager.update(
        OrderItemOrmEntity,
        { id: In(chargedIds), isPaid: false, status: In(UNCANCELLED_ITEM_STATUSES) },
        { isPaid: true },
      );
      if ((marked.affected ?? chargedIds.length) !== chargedIds.length) {
        throw new BadRequestException(PAYMENT_MESSAGES.ORDER_CHANGED);
      }
      const itemsAfter = await manager.find(OrderItemOrmEntity, { where: { orderId: dto.orderId } });
      await manager.update(
        OrderOrmEntity,
        { id: dto.orderId },
        { status: hasUnpaidActiveItems(itemsAfter) ? ORDER_STATUS.PENDING : ORDER_STATUS.PAID },
      );

      // Đã khám xong, chỉ còn chờ thu tiền => thu xong thì kết thúc lượt khám
      const paidItems = itemsAfter;
      const visit = await manager.findOne(PatientVisitOrmEntity, {
        where: { id: order.visitId },
        lock: { mode: 'pessimistic_write' },
      });
      if (visit && canCloseAfterExam(visit.status, paidItems)) {
        await manager.update(PatientVisitOrmEntity, { id: visit.id }, { status: PATIENT_VISIT_STATUS.COMPLETED });
      }

      return payment.id;
    });

    const payment = await this.paymentRepository.findById(paymentId);
    if (!payment) {
      throw new NotFoundException(PAYMENT_MESSAGES.ORDER_NOT_FOUND);
    }
    return {
      id: payment.id,
      paymentCode: payment.paymentCode,
      orderId: payment.orderId,
      amount: payment.amount,
      paymentMethod: payment.paymentMethod,
      status: payment.status,
      paidAt: payment.paidAt!,
      createdAt: payment.createdAt!,
      updatedAt: payment.updatedAt!,
      order: payment.order,
    };
  }
}
