import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { CreatePaymentUseCase, PAYMENT_MESSAGES } from '../create-payment.use-case';
import { EnsureOrderForVisitUseCase, GetOrderByVisitUseCase } from '../get-order-by-visit.use-case';
import { ORDER_ITEM_MESSAGES, UpdateOrderItemUseCase } from '../update-order-item.use-case';
import { AddOrderItemUseCase } from '../add-order-item.use-case';
import { RefundOrderUseCase } from '../refund-order.use-case';
import { OrderOrmEntity } from '../../../infrastructure/database/order.entity';
import { OrderItemOrmEntity } from '../../../infrastructure/database/order-item.entity';
import { PatientVisitOrmEntity } from '../../../../reception/infrastructure/database/patient-visit.entity';
import { OrderController } from '../../../presentation/http/controllers/order.controller';
import { FEATURE_DISABLED_MESSAGES, FEATURE_FLAGS } from '../../../../../common/constants/feature-flags.constants';
import {
  ORDER_ITEM_STATUS,
  ORDER_STATUS,
  PATIENT_VISIT_STATUS,
  PAYMENT_METHOD,
} from '../../../../../common/constants/workflow.constants';

const item = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1', orderId: 'order-1', serviceId: 'service-1', quantity: 1, price: 100000,
  status: ORDER_ITEM_STATUS.PENDING, isPaid: false, resultStatus: 'NONE', ...overrides,
});

function makePaymentHarness(
  items: any[],
  order: any = { id: 'order-1', visitId: 'visit-1', status: ORDER_STATUS.PENDING },
  visit: any = null,
) {
  const manager = {
    query: jest.fn(async (sql: string) => (sql.includes('MAX(') ? [{ max: 2 }] : [])),
    getRepository: jest.fn(() => ({
      metadata: { tablePath: 'his.payments', findColumnWithPropertyName: () => ({ databaseName: 'payment_code' }) },
    })),
    findOne: jest.fn(async (entity: unknown) => (entity === PatientVisitOrmEntity ? visit : order)),
    find: jest.fn(async () => items),
    create: jest.fn((_entity: unknown, data: any) => data),
    save: jest.fn(async (data: any) => ({ id: 'payment-1', ...data })),
    update: jest.fn(async () => ({ affected: 1 })),
  };
  const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };
  const paymentRepository = {
    findById: jest.fn(async () => ({
      id: 'payment-1', paymentCode: 'PAY-3', orderId: 'order-1', amount: 100000,
      paymentMethod: PAYMENT_METHOD.CASH, status: 'SUCCESS',
    })),
  };
  const useCase = new CreatePaymentUseCase(paymentRepository as any, dataSource as any);
  return { useCase, manager };
}

describe('Billing hardening', () => {
  describe('CreatePaymentUseCase', () => {
    it('locks the order row and charges exactly the outstanding amount', async () => {
      const { useCase, manager } = makePaymentHarness([
        item(),
        item({ id: 'item-2', isPaid: true }),
        item({ id: 'item-3', status: ORDER_ITEM_STATUS.CANCELLED, price: 500000 }),
      ]);

      await useCase.execute({ orderId: 'order-1', amount: 100000, paymentMethod: PAYMENT_METHOD.CASH });

      expect(manager.findOne).toHaveBeenCalledWith(
        OrderOrmEntity,
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
      expect(manager.save).toHaveBeenCalledWith(expect.objectContaining({ amount: 100000, paymentCode: expect.stringMatching(/^PAY\d{6}-0003$/) }));
      expect(manager.update).toHaveBeenCalledWith(OrderOrmEntity, { id: 'order-1' }, { status: ORDER_STATUS.PAID });
      const itemUpdate = manager.update.mock.calls.find((call: any[]) => call[0] === OrderItemOrmEntity);
      expect(itemUpdate?.[1]).toEqual(expect.objectContaining({ orderId: 'order-1', isPaid: false }));
      expect(itemUpdate?.[1].status).toBeDefined(); // loại dịch vụ đã hủy
    });

    it('closes a visit that was only waiting for the exam fee once everything is paid', async () => {
      const { useCase, manager } = makePaymentHarness(
        [item({ status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: 'COMPLETED' }), item({ id: 'x', status: ORDER_ITEM_STATUS.CANCELLED })],
        undefined,
        { id: 'visit-1', status: PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE },
      );
      await useCase.execute({ orderId: 'order-1', amount: 100000, paymentMethod: PAYMENT_METHOD.CASH } as any);
      expect(manager.update).toHaveBeenCalledWith(PatientVisitOrmEntity, { id: 'visit-1' }, { status: PATIENT_VISIT_STATUS.COMPLETED });
    });

    it.each([
      ['a lab test is still to be done', PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE, { status: ORDER_ITEM_STATUS.PENDING }],
      ['a result is still pending', PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE, { status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: 'PENDING' }],
      ['the patient has not seen the doctor yet', PATIENT_VISIT_STATUS.ADMITTED, { status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: 'COMPLETED' }],
    ])('does not close the visit when %s', async (_label, status, overrides) => {
      const { useCase, manager } = makePaymentHarness([item(overrides)], undefined, { id: 'visit-1', status });
      await useCase.execute({ orderId: 'order-1', amount: 100000, paymentMethod: PAYMENT_METHOD.CASH } as any);
      expect(manager.update.mock.calls.some((call: any[]) => call[0] === PatientVisitOrmEntity)).toBe(false);
    });

    it('rejects overpayment and underpayment', async () => {
      const { useCase, manager } = makePaymentHarness([item()]);
      await expect(
        useCase.execute({ orderId: 'order-1', amount: 25000000, paymentMethod: PAYMENT_METHOD.CASH }),
      ).rejects.toThrow(PAYMENT_MESSAGES.AMOUNT_MISMATCH(100000));
      await expect(
        useCase.execute({ orderId: 'order-1', amount: 50000, paymentMethod: PAYMENT_METHOD.CASH }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('rejects paying an order with nothing outstanding', async () => {
      const { useCase } = makePaymentHarness([item({ isPaid: true }), item({ id: 'x', status: ORDER_ITEM_STATUS.CANCELLED })]);
      await expect(
        useCase.execute({ orderId: 'order-1', amount: 0, paymentMethod: PAYMENT_METHOD.CASH }),
      ).rejects.toThrow(PAYMENT_MESSAGES.NOTHING_TO_PAY);
    });

    it('returns 404 for an unknown order', async () => {
      const { useCase } = makePaymentHarness([], null);
      await expect(
        useCase.execute({ orderId: 'order-x', amount: 1, paymentMethod: PAYMENT_METHOD.CASH }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('Order by visit', () => {
    const orderModel = { id: 'order-1', orderCode: 'ORD-1', visitId: 'visit-1', patientId: 'patient-1', status: ORDER_STATUS.PENDING, totalAmount: 0, items: [] };

    it('GET never creates an order and returns 404 when missing', async () => {
      const repo = { findByVisitId: jest.fn(async () => null), save: jest.fn() };
      await expect(new GetOrderByVisitUseCase(repo as any).execute('visit-1')).rejects.toBeInstanceOf(NotFoundException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    const makeEnsure = (existing: unknown, visit: unknown) => {
      const manager = {
        query: jest.fn(async (sql: string) => (sql.includes('MAX(') ? [{ max: 0 }] : [])),
        getRepository: jest.fn(() => ({
          metadata: { tablePath: 'his.orders', findColumnWithPropertyName: () => ({ databaseName: 'order_code' }) },
        })),
        findOne: jest.fn(async (entity: unknown) => (entity === OrderOrmEntity ? existing : entity === PatientVisitOrmEntity ? visit : null)),
        create: jest.fn((_entity: unknown, data: any) => data),
        save: jest.fn(async (data: any) => data),
      };
      const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };
      const repo = { findByVisitId: jest.fn(async () => orderModel) };
      return { useCase: new EnsureOrderForVisitUseCase(repo as any, dataSource as any), manager };
    };

    it('ensure is idempotent when the order already exists', async () => {
      const { useCase, manager } = makeEnsure({ id: 'order-1' }, null);
      await expect(useCase.execute('visit-1')).resolves.toEqual(expect.objectContaining({ id: 'order-1' }));
      expect(manager.save).not.toHaveBeenCalled();
      expect(manager.query.mock.calls[0][1]).toEqual(['order:visit:visit-1']);
    });

    it('ensure creates a pending order for an open visit', async () => {
      const { useCase, manager } = makeEnsure(null, { id: 'visit-1', patientId: 'patient-1', status: PATIENT_VISIT_STATUS.WAITING });
      await useCase.execute('visit-1');
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ visitId: 'visit-1', patientId: 'patient-1', status: ORDER_STATUS.PENDING, orderCode: expect.stringMatching(/^ORD\d{6}-0001$/) }),
      );
    });

    it('ensure refuses unknown or closed visits', async () => {
      await expect(makeEnsure(null, null).useCase.execute('visit-1')).rejects.toBeInstanceOf(NotFoundException);
      await expect(
        makeEnsure(null, { id: 'visit-1', status: PATIENT_VISIT_STATUS.COMPLETED }).useCase.execute('visit-1'),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('Order items', () => {
    const makeUpdate = (current: any) => {
      let items = [current];
      const orderRepository = {
        findById: jest.fn(async () => ({ id: 'order-1', visitId: 'visit-1', items })),
        saveItem: jest.fn(async (patch: any) => {
          items = [{ ...current, ...patch }];
        }),
        save: jest.fn(async (order: any) => order),
      };
      const visitRepository = { findOne: jest.fn(async () => null), save: jest.fn() };
      return { useCase: new UpdateOrderItemUseCase(orderRepository as any, visitRepository as any), orderRepository };
    };

    it('locks cancelled items', async () => {
      const { useCase, orderRepository } = makeUpdate(item({ status: ORDER_ITEM_STATUS.CANCELLED }));
      await expect(
        useCase.execute('order-1', 'item-1', { status: ORDER_ITEM_STATUS.PENDING } as any),
      ).rejects.toThrow(ORDER_ITEM_MESSAGES.CANCELLED_LOCKED);
      expect(orderRepository.saveItem).not.toHaveBeenCalled();
    });

    it('blocks performing an unpaid service', async () => {
      const { useCase } = makeUpdate(item());
      await expect(
        useCase.execute('order-1', 'item-1', { status: ORDER_ITEM_STATUS.IN_PROGRESS } as any),
      ).rejects.toThrow(ORDER_ITEM_MESSAGES.UNPAID_CANNOT_PERFORM);
    });

    it('recalculates the total without the cancelled item', async () => {
      const { useCase, orderRepository } = makeUpdate(item());
      await useCase.execute('order-1', 'item-1', { status: ORDER_ITEM_STATUS.CANCELLED } as any);
      expect(orderRepository.save).toHaveBeenCalledWith(expect.objectContaining({ totalAmount: 0 }));
    });

    it('refuses to add services to a completed visit', async () => {
      const useCase = new AddOrderItemUseCase(
        { findById: jest.fn(async () => ({ id: 'order-1', visitId: 'visit-1', items: [] })), saveItem: jest.fn() } as any,
        { findOne: jest.fn() } as any,
        { findOne: jest.fn(async () => ({ id: 'visit-1', status: PATIENT_VISIT_STATUS.COMPLETED })) } as any,
      );
      await expect(useCase.execute('order-1', { serviceId: 'service-1' } as any)).rejects.toBeInstanceOf(BadRequestException);
    });
  });

  describe('Refund endpoint', () => {
    it('is disabled by feature flag and returns 403 without touching data', async () => {
      expect(FEATURE_FLAGS.REFUND_ENABLED).toBe(false);
      const refundOrderUseCase = { execute: jest.fn() };
      const controller = Object.assign(Object.create(OrderController.prototype), { refundOrderUseCase });
      await expect(controller.refund('order-1', { itemIds: ['item-1'] }, { user: {} })).rejects.toThrow(
        new ForbiddenException(FEATURE_DISABLED_MESSAGES.REFUND),
      );
      expect(refundOrderUseCase.execute).not.toHaveBeenCalled();
    });

    it('uses pessimistic_write lock and nextSequenceCode without colliding on refund payment codes', async () => {
      const paidOrder = {
        id: 'order-1',
        orderCode: 'ORD261215-0001',
        visitId: 'visit-1',
        patientId: 'patient-1',
        status: ORDER_STATUS.PAID,
        totalAmount: 100000,
        items: [{ id: 'item-1', status: ORDER_ITEM_STATUS.PENDING, price: 100000, quantity: 1 }],
      };
      const manager = {
        findOne: jest.fn(async () => paidOrder),
        findOneOrFail: jest.fn(async () => paidOrder),
        query: jest.fn(async (sql: string) => (sql.includes('MAX(') ? [{ max: 4 }] : [])),
        getRepository: jest.fn(() => ({
          metadata: { tablePath: 'his.payments', findColumnWithPropertyName: () => ({ databaseName: 'payment_code' }) },
        })),
        create: jest.fn((_e: unknown, d: any) => d),
        save: jest.fn(async (d: any) => d),
      };
      const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };

      const result = await new RefundOrderUseCase(dataSource as any).execute('order-1', {
        itemIds: ['item-1'],
        paymentMethod: PAYMENT_METHOD.CASH,
      });

      expect(manager.findOne).toHaveBeenCalledWith(
        OrderOrmEntity,
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ paymentCode: expect.stringMatching(/^PAY\d{6}-0005$/), amount: -100000 }),
      );
      expect(result.status).toBe(ORDER_STATUS.CANCELLED);
    });
  });
});
