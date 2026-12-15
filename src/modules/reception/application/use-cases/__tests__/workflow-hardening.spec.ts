import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  CheckInUseCase,
  CompletePatientUseCase,
  GetVisitServicesUseCase,
  TransferRoomUseCase,
  UpdateVitalSignsUseCase,
  mapVisitToDto,
} from '../patient-visit.use-cases';
import {
  APPOINTMENT_MESSAGES,
  CreateAppointmentUseCase,
  ListAppointmentsUseCase,
  UpdateAppointmentUseCase, GetDoctorBusySlotsUseCase } from '../appointment.use-cases';
import { PatientVisit } from '../../../domain/entities/patient-visit.model';
import { PatientVisitOrmEntity } from '../../../infrastructure/database/patient-visit.entity';
import { AppointmentOrmEntity } from '../../../infrastructure/database/appointment.entity';
import { OrderOrmEntity } from '../../../../billing/infrastructure/database/order.entity';
import {
  APPOINTMENT_STATUS,
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
  ORDER_STATUS,
  PATIENT_VISIT_STATUS,
  STAFF_TITLE,
  VISIT_PRIORITY,
} from '../../../../../common/constants/workflow.constants';
import { localDateTime, todayIsoDate } from '../../../../../common/database/sequence.helpers';
import { ServiceOrmEntity } from '../../../../medical/infrastructure/database/service.entity';
import { OrderItemOrmEntity } from '../../../../billing/infrastructure/database/order-item.entity';

const TODAY = todayIsoDate(); // khóa STT theo ngày UTC (DATE(created_at))
const CLINIC_TODAY = localDateTime('Asia/Ho_Chi_Minh').date; // ngày hẹn theo giờ phòng khám
const DAY_MS = 24 * 60 * 60 * 1000;
const FUTURE = new Date(Date.now() + 7 * DAY_MS).toISOString().slice(0, 10);
const PAST = new Date(Date.now() - 2 * DAY_MS).toISOString().slice(0, 10);

function visitModel(overrides: Partial<Record<keyof PatientVisit, unknown>> = {}): PatientVisit {
  const v: any = {
    id: 'visit-1', visitCode: 'LK-1', patientId: 'patient-1', branchId: 'branch-1', appointmentId: null,
    currentRoomId: null, currentDoctorId: null, currentNurseId: null, queueNumber: 1,
    priorityLevel: VISIT_PRIORITY.REGULAR, queueCode: 'W001', status: PATIENT_VISIT_STATUS.ADMITTED,
    reason: null, pulse: null, bloodPressure: null, temperature: null, weight: null, height: null,
    ...overrides,
  };
  return new PatientVisit(
    v.id, v.visitCode, v.patientId, v.branchId, v.appointmentId, v.currentRoomId, v.currentDoctorId,
    v.currentNurseId, v.queueNumber, v.priorityLevel, v.queueCode, v.status, v.reason, v.pulse,
    v.bloodPressure, v.temperature, v.weight, v.height, new Date(), new Date(),
  );
}

const orderItem = (overrides: Record<string, unknown> = {}) => ({
  id: 'item-1', status: ORDER_ITEM_STATUS.PENDING, isPaid: false,
  resultStatus: ORDER_ITEM_RESULT_STATUS.NONE, price: 100000, quantity: 1, ...overrides,
});

/** EntityManager giả cho check-in: ghi lại các bản ghi được lưu. */
function makeCheckInManager(options: {
  appointment?: Record<string, unknown> | null;
  existingVisitForAppointment?: unknown;
  service?: Record<string, unknown> | null;
  maxQueueNumber?: number;
  maxQueueCode?: number;
}) {
  const saved: Array<{ entity: unknown; data: any }> = [];
  const rawResults = [{ max: options.maxQueueNumber ?? 0 }, { max: options.maxQueueCode ?? 0 }];
  const tableOf = (entity: unknown) =>
    entity === OrderOrmEntity
      ? { tablePath: 'his.orders', column: 'order_code' }
      : { tablePath: 'his.patient_visits', column: 'visit_code' };
  const manager = {
    query: jest.fn(async (sql: string) => (sql.includes('MAX(') ? [{ max: 6 }] : [])),
    getRepository: jest.fn((entity: unknown) => ({
      metadata: {
        tablePath: tableOf(entity).tablePath,
        findColumnWithPropertyName: () => ({ databaseName: tableOf(entity).column }),
      },
    })),
    findOne: jest.fn(async (entity: unknown) => {
      if (entity === AppointmentOrmEntity) return options.appointment ?? null;
      if (entity === PatientVisitOrmEntity) return options.existingVisitForAppointment ?? null;
      if (entity === ServiceOrmEntity) return options.service ?? null;
      return null;
    }),
    createQueryBuilder: jest.fn(() => {
      const qb: any = {
        select: () => qb, where: () => qb, andWhere: () => qb,
        getRawOne: async () => rawResults.shift(),
      };
      return qb;
    }),
    create: jest.fn((entity: unknown, data: any) => ({ __entity: entity, ...data })),
    save: jest.fn(async (data: any) => {
      saved.push({ entity: data.__entity, data });
      return { id: data.__entity === OrderOrmEntity ? 'order-1' : data.id ?? 'visit-1', ...data };
    }),
  };
  const dataSource = { transaction: jest.fn(async (cb: any) => cb(manager)) };
  return { manager, dataSource, saved };
}

function makeCheckIn(dataSource: unknown) {
  return new CheckInUseCase({} as any, {} as any, {} as any, {} as any, dataSource as any);
}

const baseCheckIn = { patientId: 'patient-1', branchId: 'branch-1', reason: 'Kham' };

describe('Reception workflow hardening', () => {
  describe('mapVisitToDto', () => {
    it('never fabricates diagnosis, advice or prescriptions', () => {
      const dto = mapVisitToDto(visitModel({ status: PATIENT_VISIT_STATUS.COMPLETED }));
      expect(dto.diagnosis).toBeNull();
      expect(dto.advice).toBeNull();
      expect(dto.prescriptions).toEqual([]);
    });
  });

  describe('CheckInUseCase', () => {
    it('creates the visit and its order in one transaction with sequential codes', async () => {
      const { dataSource, saved, manager } = makeCheckInManager({ maxQueueNumber: 4, maxQueueCode: 2 });

      const result = await makeCheckIn(dataSource).execute(baseCheckIn as any);

      expect(dataSource.transaction).toHaveBeenCalledTimes(1);
      expect(manager.query.mock.calls[0][1]).toEqual([`checkin:branch-1:${TODAY}`]);
      expect(result.queueNumber).toBe(5);
      expect(result.queueCode).toBe('W003');
      expect(result.status).toBe(PATIENT_VISIT_STATUS.ADMITTED);
      expect(result.visitCode).toMatch(/^LK\d{6}-0007$/);
      const order = saved.find((row) => row.entity === OrderOrmEntity)?.data;
      expect(order).toEqual(
        expect.objectContaining({ visitId: 'visit-1', patientId: 'patient-1', status: ORDER_STATUS.PENDING, totalAmount: 0 }),
      );
      expect(order.orderCode).toMatch(/^ORD\d{6}-0007$/);
    });

    it('uses the emergency queue prefix for emergency patients', async () => {
      const { dataSource } = makeCheckInManager({});
      const result = await makeCheckIn(dataSource).execute({ ...baseCheckIn, priorityLevel: VISIT_PRIORITY.EMERGENCY } as any);
      expect(result.queueCode).toBe('E001');
    });

    it('marks a valid appointment of today as CHECKED_IN', async () => {
      const appointment = {
        id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1',
        status: APPOINTMENT_STATUS.BOOKED, appointmentDate: CLINIC_TODAY,
      };
      const { dataSource, manager } = makeCheckInManager({ appointment });

      await makeCheckIn(dataSource).execute({ ...baseCheckIn, appointmentId: 'appt-1' } as any);

      expect(appointment.status).toBe(APPOINTMENT_STATUS.CHECKED_IN);
      expect(manager.findOne).toHaveBeenCalledWith(
        AppointmentOrmEntity,
        expect.objectContaining({ lock: { mode: 'pessimistic_write' } }),
      );
    });

    it.each([
      ['unknown appointment', null, NotFoundException],
      ['appointment of another patient', { patientId: 'patient-2' }, BadRequestException],
      ['appointment of another branch', { branchId: 'branch-2' }, BadRequestException],
      ['cancelled appointment', { status: APPOINTMENT_STATUS.CANCELLED }, ConflictException],
      ['appointment on another day', { appointmentDate: FUTURE }, BadRequestException],
    ])('rejects %s', async (_label, patch, error) => {
      const appointment =
        patch === null
          ? null
          : { id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1', status: APPOINTMENT_STATUS.CONFIRMED, appointmentDate: CLINIC_TODAY, ...patch };
      const { dataSource, saved } = makeCheckInManager({ appointment });

      await expect(
        makeCheckIn(dataSource).execute({ ...baseCheckIn, appointmentId: 'appt-1' } as any),
      ).rejects.toBeInstanceOf(error);
      expect(saved).toHaveLength(0);
    });

    it('adds the booked exam service at its listed price and keeps the booked doctor', async () => {
      const appointment = {
        id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1', status: APPOINTMENT_STATUS.BOOKED,
        appointmentDate: CLINIC_TODAY, doctorId: 'doctor-7', serviceId: 'service-exam',
      };
      const service = {
        id: 'service-exam',
        prices: [
          { priceType: 'LISTED', amount: '120000.00', effectiveDate: '2026-01-01' },
          { priceType: 'LISTED', amount: '150000.00', effectiveDate: '2026-06-01' },
          { priceType: 'VIP', amount: '500000.00', effectiveDate: '2026-06-01' },
        ],
      };
      const { dataSource, saved } = makeCheckInManager({ appointment, service });

      const result = await makeCheckIn(dataSource).execute({ ...baseCheckIn, appointmentId: 'appt-1' } as any);

      expect(result.currentDoctorId).toBe('doctor-7');
      expect(result.status).toBe(PATIENT_VISIT_STATUS.ADMITTED);
      const order = saved.find((row) => row.entity === OrderOrmEntity)?.data;
      expect(order.totalAmount).toBe(150000);
      const orderItem = saved.find((row) => row.entity === OrderItemOrmEntity)?.data;
      expect(orderItem).toEqual(
        expect.objectContaining({ orderId: 'order-1', serviceId: 'service-exam', quantity: 1, price: 150000, isPaid: false, status: ORDER_ITEM_STATUS.PENDING }),
      );
    });

    it('lets a walk-in pick an exam service and an explicit doctor overrides nothing booked', async () => {
      const service = { id: 'service-walkin', prices: [{ priceType: 'LISTED', amount: 90000, effectiveDate: '2026-01-01' }] };
      const { dataSource, saved } = makeCheckInManager({ service });

      const result = await makeCheckIn(dataSource).execute({ ...baseCheckIn, serviceId: 'service-walkin' } as any);

      expect(result.currentDoctorId).toBeNull();
      expect(saved.find((row) => row.entity === OrderItemOrmEntity)?.data.price).toBe(90000);
    });

    it('rejects an unknown exam service without saving anything', async () => {
      const { dataSource, saved } = makeCheckInManager({ service: null });
      await expect(
        makeCheckIn(dataSource).execute({ ...baseCheckIn, serviceId: 'service-x' } as any),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(saved.some((row) => row.entity === OrderOrmEntity || row.entity === OrderItemOrmEntity)).toBe(false);
    });

    it('creates an order without items when no service is booked or chosen', async () => {
      const { dataSource, saved } = makeCheckInManager({});
      await makeCheckIn(dataSource).execute(baseCheckIn as any);
      expect(saved.some((row) => row.entity === OrderItemOrmEntity)).toBe(false);
      expect(saved.find((row) => row.entity === OrderOrmEntity)?.data.totalAmount).toBe(0);
    });

    it('rejects checking in the same appointment twice', async () => {
      const appointment = { id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1', status: APPOINTMENT_STATUS.BOOKED, appointmentDate: CLINIC_TODAY };
      const { dataSource } = makeCheckInManager({ appointment, existingVisitForAppointment: { id: 'visit-0' } });

      await expect(
        makeCheckIn(dataSource).execute({ ...baseCheckIn, appointmentId: 'appt-1' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('TransferRoomUseCase', () => {
    const makeTransfer = (status: string, items: unknown[] | null) => {
      const visitRepository = {
        findById: jest.fn(async () => visitModel({ status })),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const orderRepository = { findByVisitId: jest.fn(async () => (items ? { items } : null)) };
      const onDuty = { staffId: 'doctor-1', isAcceptingPatients: true, staff: { title: STAFF_TITLE.DOCTOR } };
      const attendanceRepository = { findOne: jest.fn(async () => onDuty), find: jest.fn(async () => [onDuty]) };
      const assignmentRepository = { find: jest.fn(async () => [{ staffId: 'doctor-1', roomId: 'room-1' }]) };
      const useCase = new TransferRoomUseCase(
        visitRepository as any,
        attendanceRepository as any,
        assignmentRepository as any,
        orderRepository as any,
      );
      return { useCase, visitRepository };
    };

    it('refuses to send a patient to services before payment', async () => {
      const { useCase, visitRepository } = makeTransfer(PATIENT_VISIT_STATUS.PENDING_PAYMENT, [orderItem()]);
      await expect(
        useCase.execute('visit-1', { roomId: 'room-1', status: PATIENT_VISIT_STATUS.WAITING_SERVICE } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(visitRepository.save).not.toHaveBeenCalled();
    });

    it('refuses arbitrary target statuses such as COMPLETED', async () => {
      const { useCase } = makeTransfer(PATIENT_VISIT_STATUS.ADMITTED, []);
      await expect(
        useCase.execute('visit-1', { roomId: 'room-1', status: PATIENT_VISIT_STATUS.COMPLETED } as any),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('refuses to dispatch a completed visit', async () => {
      const { useCase } = makeTransfer(PATIENT_VISIT_STATUS.COMPLETED, []);
      await expect(useCase.execute('visit-1', { roomId: 'room-1' } as any)).rejects.toBeInstanceOf(BadRequestException);
    });

    it('moves a paid visit to WAITING_SERVICE by default', async () => {
      const { useCase } = makeTransfer(PATIENT_VISIT_STATUS.PENDING_PAYMENT, [orderItem({ isPaid: true })]);
      const result = await useCase.execute('visit-1', { roomId: 'room-1' } as any);
      expect(result.status).toBe(PATIENT_VISIT_STATUS.WAITING_SERVICE);
    });

    it('allows transferring to a LABORATORY room when a TECHNICIAN is checked in', async () => {
      const visitRepository = {
        findById: jest.fn(async () => visitModel({ status: PATIENT_VISIT_STATUS.PENDING_PAYMENT })),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const orderRepository = { findByVisitId: jest.fn(async () => ({ items: [orderItem({ isPaid: true })] })) };
      const onDutyTech = { staffId: 'tech-1', isAcceptingPatients: true, staff: { title: STAFF_TITLE.TECHNICIAN } };
      const attendanceRepository = { findOne: jest.fn(), find: jest.fn(async () => [onDutyTech]) };
      const assignmentRepository = { find: jest.fn(async () => [{ staffId: 'tech-1', roomId: 'lab-1' }]) };
      const roomRepository = { findOne: jest.fn(async () => ({ id: 'lab-1', type: 'LABORATORY' })) };
      const useCase = new TransferRoomUseCase(
        visitRepository as any,
        attendanceRepository as any,
        assignmentRepository as any,
        orderRepository as any,
        roomRepository as any,
      );
      const result = await useCase.execute('visit-1', {
        roomId: 'lab-1',
        status: PATIENT_VISIT_STATUS.WAITING_SERVICE,
      } as any);
      expect(result.status).toBe(PATIENT_VISIT_STATUS.WAITING_SERVICE);
    });
  });

  describe('UpdateVitalSignsUseCase', () => {
    it('rejects mutating vitals once visit is COMPLETED or CANCELLED', async () => {
      for (const status of [PATIENT_VISIT_STATUS.COMPLETED, PATIENT_VISIT_STATUS.CANCELLED]) {
        const repo = { findById: jest.fn(async () => visitModel({ status })), save: jest.fn() };
        await expect(
          new UpdateVitalSignsUseCase(repo as any).execute('visit-1', { pulse: 80 }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(repo.save).not.toHaveBeenCalled();
      }
    });
  });

  describe('CompletePatientUseCase (conclusion)', () => {
    const makeComplete = (items: unknown[]) => {
      const visitRepository = {
        findById: jest.fn(async () => visitModel({ status: PATIENT_VISIT_STATUS.IN_CONCLUSION, currentDoctorId: 'doctor-1' })),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const useCase = new CompletePatientUseCase(
        visitRepository as any,
        { findByVisitId: jest.fn(async () => ({ items })) } as any,
        { findOne: jest.fn() } as any,
      );
      return { useCase, visitRepository };
    };

    it('cannot close a visit while a result is still pending', async () => {
      const { useCase, visitRepository } = makeComplete([
        orderItem({ isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.PENDING }),
      ]);
      await expect(useCase.execute('visit-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(visitRepository.save).not.toHaveBeenCalled();
    });

    it('cannot close a visit with unpaid services', async () => {
      const { useCase } = makeComplete([orderItem({ isPaid: false, status: ORDER_ITEM_STATUS.COMPLETED })]);
      await expect(useCase.execute('visit-1')).rejects.toBeInstanceOf(BadRequestException);
    });

    it('closes the visit when everything is done and paid', async () => {
      const { useCase } = makeComplete([
        orderItem({ isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED }),
        orderItem({ id: 'item-2', status: ORDER_ITEM_STATUS.CANCELLED }),
      ]);
      const result = await useCase.execute('visit-1');
      expect(result.status).toBe(PATIENT_VISIT_STATUS.COMPLETED);
    });
  });

  describe('CompletePatientUseCase (conclusion with the exam fee item still open)', () => {
    const make = (items: any[]) => {
      const visitRepository = {
        findById: jest.fn(async () =>
          visitModel({ status: PATIENT_VISIT_STATUS.IN_CONCLUSION, currentRoomId: 'room-clinic', currentDoctorId: 'doctor-1' }),
        ),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const orderRepository = { findByVisitId: jest.fn(async () => ({ items })), saveItem: jest.fn(async (item: any) => item) };
      const capabilityRepository = { find: jest.fn(async () => [{ roomId: 'room-clinic', serviceId: 'svc-exam' }]) };
      const useCase = new CompletePatientUseCase(visitRepository as any, orderRepository as any, { findOne: jest.fn() } as any, capabilityRepository as any);
      return { useCase, orderRepository, visitRepository };
    };
    const lab = orderItem({ id: 'lab', serviceId: 'svc-lab', isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED });

    it('closes the paid exam item of the clinic room and completes the visit', async () => {
      const exam = orderItem({ id: 'exam', serviceId: 'svc-exam', isPaid: true, status: ORDER_ITEM_STATUS.PENDING, resultStatus: 'NONE' });
      const { useCase, orderRepository } = make([exam, lab]);
      const result = await useCase.execute('visit-1');
      expect(orderRepository.saveItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'exam', status: ORDER_ITEM_STATUS.COMPLETED, performedById: 'doctor-1' }));
      expect(result.status).toBe(PATIENT_VISIT_STATUS.COMPLETED);
    });

    it('refuses (and closes nothing) while the exam fee is unpaid', async () => {
      const exam = orderItem({ id: 'exam', serviceId: 'svc-exam', isPaid: false, status: ORDER_ITEM_STATUS.PENDING, resultStatus: 'NONE' });
      const { useCase, orderRepository, visitRepository } = make([exam, lab]);
      await expect(useCase.execute('visit-1')).rejects.toThrow(/chưa thanh toán/);
      expect(orderRepository.saveItem).not.toHaveBeenCalled();
      expect(visitRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('CompletePatientUseCase (doctor finishes the exam)', () => {
    const makeExamComplete = (items: any[], roomServiceIds: string[]) => {
      const visitRepository = {
        findById: jest.fn(async () =>
          visitModel({ status: PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM, currentRoomId: 'room-clinic', currentDoctorId: 'doctor-1' }),
        ),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const orderRepository = {
        findByVisitId: jest.fn(async () => ({ items })),
        saveItem: jest.fn(async (item: any) => item),
      };
      const capabilityRepository = {
        find: jest.fn(async () => roomServiceIds.map((serviceId) => ({ roomId: 'room-clinic', serviceId }))),
      };
      const useCase = new CompletePatientUseCase(
        visitRepository as any,
        orderRepository as any,
        { findOne: jest.fn(async () => ({ id: 'room-coord' })) } as any,
        capabilityRepository as any,
      );
      return { useCase, orderRepository };
    };

    it('closes the exam service of this clinic room with the current doctor and completes the visit', async () => {
      const exam = orderItem({ id: 'exam', serviceId: 'svc-exam', isPaid: true, status: ORDER_ITEM_STATUS.PENDING, resultStatus: 'NONE' });
      const { useCase, orderRepository } = makeExamComplete([exam], ['svc-exam']);

      const result = await useCase.execute('visit-1');

      expect(orderRepository.saveItem).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'exam',
          status: ORDER_ITEM_STATUS.COMPLETED,
          resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED,
          performedById: 'doctor-1',
        }),
      );
      expect(result.status).toBe(PATIENT_VISIT_STATUS.COMPLETED);
    });

    it('leaves lab/imaging services of other rooms open and sends the patient to coordination', async () => {
      const exam = orderItem({ id: 'exam', serviceId: 'svc-exam', isPaid: true, status: ORDER_ITEM_STATUS.PENDING });
      const lab = orderItem({ id: 'lab', serviceId: 'svc-lab', isPaid: false, status: ORDER_ITEM_STATUS.PENDING });
      const { useCase, orderRepository } = makeExamComplete([exam, lab], ['svc-exam']);

      const result = await useCase.execute('visit-1');

      expect(orderRepository.saveItem).toHaveBeenCalledTimes(1);
      expect(orderRepository.saveItem).toHaveBeenCalledWith(expect.objectContaining({ id: 'exam' }));
      expect(result.status).toBe(PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE);
    });

    it('does not rewrite services that are already finished or cancelled', async () => {
      const done = orderItem({ id: 'done', serviceId: 'svc-exam', isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED });
      const cancelled = orderItem({ id: 'cancelled', serviceId: 'svc-exam', status: ORDER_ITEM_STATUS.CANCELLED });
      const { useCase, orderRepository } = makeExamComplete([done, cancelled], ['svc-exam']);
      await useCase.execute('visit-1');
      expect(orderRepository.saveItem).not.toHaveBeenCalled();
    });
  });

  describe('CompletePatientUseCase (exam done, fee paid afterwards)', () => {
    const makeDone = (items: unknown[]) => {
      const visitRepository = {
        findById: jest.fn(async () => visitModel({ status: PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE })),
        save: jest.fn(async (data: any) => visitModel(data)),
      };
      const useCase = new CompletePatientUseCase(
        visitRepository as any,
        { findByVisitId: jest.fn(async () => ({ items })) } as any,
        { findOne: jest.fn() } as any,
      );
      return { useCase, visitRepository };
    };

    it('closes the visit when every service has its result and is paid', async () => {
      const { useCase } = makeDone([
        orderItem({ isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED }),
      ]);
      expect((await useCase.execute('visit-1')).status).toBe(PATIENT_VISIT_STATUS.COMPLETED);
    });

    it.each([
      ['unpaid', { isPaid: false, status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED }],
      ['not performed', { isPaid: true, status: ORDER_ITEM_STATUS.PENDING }],
    ])('refuses while a service is %s', async (_label, overrides) => {
      const { useCase, visitRepository } = makeDone([orderItem(overrides)]);
      await expect(useCase.execute('visit-1')).rejects.toBeInstanceOf(BadRequestException);
      expect(visitRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('GetVisitServicesUseCase (patient view of services/results)', () => {
    const order = {
      orderCode: 'ORD1', status: 'PENDING', totalAmount: '250000.00',
      items: [
        orderItem({ id: 'exam', serviceId: 'svc-exam', price: '150000.00', isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED,
          resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED, resultNotes: 'Viem hong cap',
          service: { code: 'KB', name: 'Kham noi', category: 'EXAMINATION' },
          performedBy: { fullName: 'BS E2E', identityNumber: '037090123456', phone: '0988777666' } }),
        orderItem({ id: 'lab', serviceId: 'svc-lab', price: '100000.00', resultStatus: ORDER_ITEM_RESULT_STATUS.PENDING,
          resultNotes: 'draft not ready', service: { code: 'XN', name: 'Xet nghiem', category: 'LAB_TEST' } }),
      ],
    };
    const makeUseCase = (found: unknown) =>
      new GetVisitServicesUseCase(
        { findById: jest.fn(async () => found) } as any,
        { findByVisitId: jest.fn(async () => order) } as any,
      );

    it('returns services with names and only finished result notes, without staff personal data', async () => {
      const result = await makeUseCase(visitModel({}) ).execute('visit-1');
      expect(result).toEqual(expect.objectContaining({ orderCode: 'ORD1', totalAmount: 250000 }));
      expect(result.items[0]).toEqual(expect.objectContaining({
        serviceName: 'Kham noi', category: 'EXAMINATION', price: 150000, resultNotes: 'Viem hong cap', performedByName: 'BS E2E',
      }));
      expect(result.items[1].resultNotes).toBeNull();
      expect(JSON.stringify(result)).not.toContain('037090123456');
      expect(JSON.stringify(result)).not.toContain('0988777666');
    });

    it('404s for an unknown visit before anything is returned', async () => {
      await expect(makeUseCase(null).getVisitPatientId('nope')).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('GetDoctorBusySlotsUseCase', () => {
    it('lists taken slots of the day (ignoring cancelled and other branches) without patient data', async () => {
      const repository = {
        getDoctorAppointments: jest.fn(async () => [
          { startTime: '10:00', endTime: '10:30', status: APPOINTMENT_STATUS.BOOKED, branchId: 'b-1', patientId: 'p-1' },
          { startTime: '08:00', endTime: '08:30', status: APPOINTMENT_STATUS.CHECKED_IN, branchId: 'b-1', patientId: 'p-2' },
          { startTime: '09:00', endTime: '09:30', status: APPOINTMENT_STATUS.CANCELLED, branchId: 'b-1', patientId: 'p-3' },
          { startTime: '11:00', endTime: '11:30', status: APPOINTMENT_STATUS.BOOKED, branchId: 'b-2', patientId: 'p-4' },
        ]),
      };
      const slots = await new GetDoctorBusySlotsUseCase(repository as any).execute({ doctorId: 'd-1', date: '2026-12-16', branchId: 'b-1' });
      expect(repository.getDoctorAppointments).toHaveBeenCalledWith('d-1', '2026-12-16');
      expect(slots).toEqual([
        { startTime: '08:00', endTime: '08:30' },
        { startTime: '10:00', endTime: '10:30' },
      ]);
    });
  });

  describe('Appointments', () => {
    const existing = (overrides: Record<string, unknown> = {}) => ({
      id: 'appt-1', patientId: 'patient-1', doctorId: 'doctor-1', appointmentDate: FUTURE,
      startTime: '08:30', endTime: '09:00', status: APPOINTMENT_STATUS.BOOKED, ...overrides,
    });
    const makeRepo = (sameDay: unknown[] = []) => ({
      findAll: jest.fn(async () => []),
      findById: jest.fn(async () => existing()),
      getDoctorAppointments: jest.fn(async () => sameDay),
      nextCode: jest.fn(async () => 'LH-0001'),
      save: jest.fn(async (data: any) => ({ id: 'appt-new', ...data })),
    });
    const booking = (overrides: Record<string, unknown> = {}) => ({
      patientId: 'patient-1', branchId: 'branch-1', doctorId: 'doctor-1',
      appointmentDate: FUTURE, startTime: '09:00', endTime: '09:30', ...overrides,
    });
    const create = (repo: any) =>
      new CreateAppointmentUseCase(repo, { findById: jest.fn(async () => ({ id: 'patient-1', phone: '0900000000' })) } as any);

    it('rejects booking in the past', async () => {
      await expect(create(makeRepo()).execute(booking({ appointmentDate: PAST }) as any)).rejects.toThrow(
        APPOINTMENT_MESSAGES.PAST_DATE,
      );
    });

    it('rejects a start time that already passed today (clinic time)', async () => {
      const now = new Date();
      const earlier = new Date(now.getTime() - 60 * 60 * 1000);
      const clinic = localDateTime('Asia/Ho_Chi_Minh', earlier);
      if (clinic.date !== CLINIC_TODAY) return; // vừa qua nửa đêm: không có giờ "đã qua" trong hôm nay
      const endHour = Math.min(Number(clinic.time.slice(0, 2)) + 1, 23);
      const end = `${String(endHour).padStart(2, '0')}:59`;
      await expect(
        create(makeRepo()).execute(booking({ appointmentDate: CLINIC_TODAY, startTime: clinic.time, endTime: end, doctorId: undefined }) as any),
      ).rejects.toThrow(APPOINTMENT_MESSAGES.PAST_TIME);
    });

    it('creates the guest patient with the gender given on the booking form', async () => {
      const patientRepository = {
        findAllByPhone: jest.fn(async () => []),
        nextCode: jest.fn(async () => 'BN-2026-0009'),
        save: jest.fn(async (data: any) => ({ id: 'guest-1', ...data })),
      };
      const useCase = new CreateAppointmentUseCase(makeRepo() as any, patientRepository as any);
      await useCase.execute(
        booking({ patientId: undefined, phone: '0911222333', patientFullName: 'Khach E2E', patientGender: 'FEMALE' }) as any,
      );
      expect(patientRepository.save).toHaveBeenCalledWith(expect.objectContaining({ gender: 'FEMALE' }));
    });

    it('rejects end time not after start time and malformed times', async () => {
      await expect(create(makeRepo()).execute(booking({ endTime: '09:00' }) as any)).rejects.toThrow(
        APPOINTMENT_MESSAGES.END_BEFORE_START,
      );
      await expect(create(makeRepo()).execute(booking({ startTime: '9h' }) as any)).rejects.toThrow(
        APPOINTMENT_MESSAGES.INVALID_TIME,
      );
    });

    it('rejects a slot overlapping another booking of the same doctor', async () => {
      const repo = makeRepo([existing({ id: 'appt-9', startTime: '09:15', endTime: '09:45' })]);
      await expect(create(repo).execute(booking() as any)).rejects.toBeInstanceOf(ConflictException);
      expect(repo.save).not.toHaveBeenCalled();
    });

    it('ignores cancelled bookings when checking overlaps and uses a sequence code', async () => {
      const repo = makeRepo([existing({ id: 'appt-9', startTime: '09:00', endTime: '09:30', status: APPOINTMENT_STATUS.CANCELLED })]);
      await create(repo).execute(booking() as any);
      expect(repo.nextCode).toHaveBeenCalledWith(`LH${FUTURE.replace(/-/g, '').slice(2)}-`);
      expect(repo.save).toHaveBeenCalledWith(expect.objectContaining({ appointmentCode: 'LH-0001' }));
    });

    it('re-validates the slot on update but does not collide with itself', async () => {
      const repo = makeRepo([existing()]);
      const useCase = new UpdateAppointmentUseCase(repo as any);
      await useCase.execute('appt-1', { startTime: '08:45', endTime: '09:15' } as any);
      expect(repo.save).toHaveBeenCalled();

      const clashing = makeRepo([existing(), existing({ id: 'appt-2', startTime: '09:00', endTime: '09:30' })]);
      await expect(
        new UpdateAppointmentUseCase(clashing as any).execute('appt-1', { startTime: '08:45', endTime: '09:15' } as any),
      ).rejects.toBeInstanceOf(ConflictException);
    });

    it('forwards the patientId filter to the repository', async () => {
      const repo = makeRepo();
      await new ListAppointmentsUseCase(repo as any).execute({ patientId: 'patient-1' });
      expect(repo.findAll).toHaveBeenCalledWith({ patientId: 'patient-1' });
    });
  });
});
