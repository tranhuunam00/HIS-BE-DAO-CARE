import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException, BadRequestException } from '@nestjs/common';
import { DeleteOrderItemUseCase, IOrderRepositoryToken } from '../delete-order-item.use-case';
import { PatientVisitOrmEntity } from '../../../../reception/infrastructure/database/patient-visit.entity';
import { ORDER_ITEM_STATUS, ORDER_STATUS, PATIENT_VISIT_STATUS } from '../../../../../common/constants/workflow.constants';

describe('DeleteOrderItemUseCase', () => {
  let deleteOrderItemUseCase: DeleteOrderItemUseCase;
  let mockOrderRepository: any;
  let mockVisitRepository: any;

  const mockOrder = {
    id: 'order-1',
    orderCode: 'ORD0001',
    visitId: 'visit-1',
    patientId: 'patient-1',
    status: 'PENDING',
    totalAmount: 100000,
    items: [
      {
        id: 'item-1',
        orderId: 'order-1',
        serviceId: 'svc-1',
        quantity: 1,
        price: 100000,
        status: ORDER_ITEM_STATUS.PENDING,
        isPaid: false,
      },
    ],
  };

  const mockVisit = {
    id: 'visit-1',
    status: PATIENT_VISIT_STATUS.WAITING_SERVICE,
  };

  beforeEach(async () => {
    mockOrderRepository = {
      findById: jest.fn(async () => mockOrder),
      findItemById: jest.fn(async (id) => mockOrder.items.find(i => i.id === id)),
      deleteItem: jest.fn(async () => {}),
      deleteUnpaidPendingItem: jest.fn(async () => true),
      save: jest.fn(async (order) => order),
    };

    mockVisitRepository = {
      findOne: jest.fn(async () => mockVisit),
      save: jest.fn(async (visit) => visit),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DeleteOrderItemUseCase,
        {
          provide: IOrderRepositoryToken,
          useValue: mockOrderRepository,
        },
        {
          provide: getRepositoryToken(PatientVisitOrmEntity),
          useValue: mockVisitRepository,
        },
      ],
    }).compile();

    deleteOrderItemUseCase = module.get<DeleteOrderItemUseCase>(DeleteOrderItemUseCase);
  });

  it('should successfully delete a pending, unpaid order item', async () => {
    // Setup order with item-1
    const orderWithDeletedItem = {
      ...mockOrder,
      items: [], // mock it being deleted in DB
    };
    mockOrderRepository.findById
      .mockResolvedValueOnce(mockOrder) // first find
      .mockResolvedValueOnce(orderWithDeletedItem); // find after delete

    const result = await deleteOrderItemUseCase.execute('order-1', 'item-1');

    expect(mockOrderRepository.deleteUnpaidPendingItem).toHaveBeenCalledWith('item-1');
    expect(mockOrderRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'order-1',
        totalAmount: 0,
      })
    );
    expect(result.items).toHaveLength(0);
  });

  it('should throw NotFoundException if order does not exist', async () => {
    mockOrderRepository.findById.mockResolvedValue(null);

    await expect(
      deleteOrderItemUseCase.execute('invalid-order', 'item-1')
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw NotFoundException if item does not exist or belongs to another order', async () => {
    mockOrderRepository.findItemById.mockResolvedValue(null);

    await expect(
      deleteOrderItemUseCase.execute('order-1', 'invalid-item')
    ).rejects.toThrow(NotFoundException);
  });

  it('should throw BadRequestException if item status is not PENDING', async () => {
    const nonPendingItem = {
      id: 'item-1',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.IN_PROGRESS,
      isPaid: false,
    };
    mockOrderRepository.findItemById.mockResolvedValue(nonPendingItem);

    await expect(
      deleteOrderItemUseCase.execute('order-1', 'item-1')
    ).rejects.toThrow(BadRequestException);
  });

  it('should throw BadRequestException if item is already paid (Boundary Case)', async () => {
    const paidItem = {
      id: 'item-1',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.PENDING,
      isPaid: true, // paid item
    };
    mockOrderRepository.findItemById.mockResolvedValue(paidItem);

    await expect(
      deleteOrderItemUseCase.execute('order-1', 'item-1')
    ).rejects.toThrow(BadRequestException);
  });

  it('refuses when the cashier collects the item between the check and the delete (race)', async () => {
    // Lúc đọc: chưa thu. Thu ngân thu tiền ngay sau đó → câu lệnh xóa có điều kiện không xóa được dòng nào
    mockOrderRepository.findById.mockResolvedValue(mockOrder);
    mockOrderRepository.findItemById.mockResolvedValue({ id: 'item-1', orderId: 'order-1', status: ORDER_ITEM_STATUS.PENDING, isPaid: false });
    mockOrderRepository.deleteUnpaidPendingItem.mockResolvedValueOnce(false);

    await expect(deleteOrderItemUseCase.execute('order-1', 'item-1')).rejects.toThrow('vừa được thu tiền');
    expect(mockOrderRepository.save).not.toHaveBeenCalled();
  });

  it('should update visit status to ALL_SERVICES_DONE when deleting the last uncompleted item and remaining items are fully completed', async () => {
    const itemToDelete = {
      id: 'item-2',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.PENDING,
      isPaid: false,
    };
    const completedItem = {
      id: 'item-1',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.COMPLETED,
      resultStatus: 'COMPLETED',
      isPaid: true,
    };
    
    mockOrderRepository.findItemById.mockResolvedValue(itemToDelete);
    
    mockOrderRepository.findById
      .mockResolvedValueOnce({
        ...mockOrder,
        items: [completedItem, itemToDelete],
      })
      .mockResolvedValueOnce({
        ...mockOrder,
        items: [completedItem],
      });

    mockVisit.status = PATIENT_VISIT_STATUS.WAITING_SERVICE;

    await deleteOrderItemUseCase.execute('order-1', 'item-2');

    expect(mockVisitRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'visit-1',
        status: PATIENT_VISIT_STATUS.ALL_SERVICES_DONE,
      })
    );
  });

  it('should NOT update visit status to ALL_SERVICES_DONE if there is still a completed item with PENDING resultStatus (Boundary Case)', async () => {
    const itemToDelete = {
      id: 'item-2',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.PENDING,
      isPaid: false,
    };
    const pendingResultItem = {
      id: 'item-1',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.COMPLETED,
      resultStatus: 'PENDING',
      isPaid: true,
    };
    
    mockOrderRepository.findItemById.mockResolvedValue(itemToDelete);
    
    mockOrderRepository.findById
      .mockResolvedValueOnce({
        ...mockOrder,
        items: [pendingResultItem, itemToDelete],
      })
      .mockResolvedValueOnce({
        ...mockOrder,
        items: [pendingResultItem],
      });

    mockVisit.status = PATIENT_VISIT_STATUS.WAITING_SERVICE;
    mockVisitRepository.save.mockClear();

    await deleteOrderItemUseCase.execute('order-1', 'item-2');

    expect(mockVisitRepository.save).not.toHaveBeenCalled();
    expect(mockVisit.status).not.toBe(PATIENT_VISIT_STATUS.ALL_SERVICES_DONE);
  });

  it('restores PAID order status and exits PENDING_PAYMENT when the last unpaid item is deleted', async () => {
    const unpaidItem = {
      id: 'item-2',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.PENDING,
      isPaid: false,
      price: 50000,
      quantity: 1,
    };
    const paidPendingItem = {
      id: 'item-1',
      orderId: 'order-1',
      status: ORDER_ITEM_STATUS.PENDING,
      isPaid: true,
      price: 100000,
      quantity: 1,
    };

    mockOrderRepository.findItemById.mockResolvedValue(unpaidItem);
    mockOrderRepository.findById
      .mockResolvedValueOnce({ ...mockOrder, status: ORDER_STATUS.PENDING, items: [paidPendingItem, unpaidItem] })
      .mockResolvedValueOnce({ ...mockOrder, status: ORDER_STATUS.PENDING, items: [paidPendingItem] });
    mockVisit.status = PATIENT_VISIT_STATUS.PENDING_PAYMENT;

    await deleteOrderItemUseCase.execute('order-1', 'item-2');

    expect(mockOrderRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'order-1', status: ORDER_STATUS.PAID, totalAmount: 100000 }),
    );
    expect(mockVisitRepository.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'visit-1', status: PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE }),
    );
  });
});
