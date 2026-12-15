import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import {
  CheckInUseCase,
  CompletePatientUseCase,
  TransferRoomUseCase,
  UpdateVitalSignsUseCase,
  mapVisitToDto,
} from '../patient-visit.use-cases';
import {
  APPOINTMENT_MESSAGES,
  CreateAppointmentUseCase,
  ListAppointmentsUseCase,
  UpdateAppointmentUseCase,
} from '../appointment.use-cases';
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
import { todayIsoDate } from '../../../../../common/database/sequence.helpers';

const TODAY = todayIsoDate();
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
        status: APPOINTMENT_STATUS.BOOKED, appointmentDate: TODAY,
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
          : { id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1', status: APPOINTMENT_STATUS.CONFIRMED, appointmentDate: TODAY, ...patch };
      const { dataSource, saved } = makeCheckInManager({ appointment });

      await expect(
        makeCheckIn(dataSource).execute({ ...baseCheckIn, appointmentId: 'appt-1' } as any),
      ).rejects.toBeInstanceOf(error);
      expect(saved).toHaveLength(0);
    });

    it('rejects checking in the same appointment twice', async () => {
      const appointment = { id: 'appt-1', patientId: 'patient-1', branchId: 'branch-1', status: APPOINTMENT_STATUS.BOOKED, appointmentDate: TODAY };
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
