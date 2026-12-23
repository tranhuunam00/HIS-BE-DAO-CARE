import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  CreateAppointmentUseCase,
  UpdateAppointmentUseCase,
  ListAppointmentsUseCase,
  GetAppointmentUseCase,
  CancelAppointmentUseCase,
  CANCEL_MESSAGES,
  appointmentStartsAt,
  validateAppointmentSlot,
  APPOINTMENT_MESSAGES,
} from '../appointment.use-cases';
import { todayIsoDate } from '../../../../../common/database/sequence.helpers';
import { IAppointmentRepository } from '../../../domain/repositories/appointment.repository.interface';
import { IPatientRepository } from '../../../domain/repositories/patient.repository.interface';
import { Appointment } from '../../../domain/entities/appointment.model';
import { Patient } from '../../../domain/entities/patient.model';

describe('AppointmentUseCases', () => {
  let mockAppointmentRepository: jest.Mocked<IAppointmentRepository>;
  let mockPatientRepository: jest.Mocked<IPatientRepository>;
  let createAppointmentUseCase: CreateAppointmentUseCase;
  let updateAppointmentUseCase: UpdateAppointmentUseCase;
  let listAppointmentsUseCase: ListAppointmentsUseCase;
  let getAppointmentUseCase: GetAppointmentUseCase;

  const mockPatient = new Patient(
    'patient-uuid-123',
    'BN-2026-0001',
    'NGUYỄN VĂN A',
    '1900-01-01',
    'OTHER',
    '0961766816',
    null, null, null, null, null, null, null,
    new Date(), new Date()
  );

  // Ngày hẹn luôn ở tương lai để qua kiểm tra 'không đặt lịch ngày đã qua'
  const FUTURE_DATE = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const mockAppointment = new Appointment(
    'appointment-uuid-1',
    'LH260706-0001',
    'patient-uuid-123',
    'branch-uuid-1',
    'doctor-uuid-1',
    'room-uuid-1',
    'service-uuid-1',
    FUTURE_DATE,
    '08:30',
    '09:00',
    'BOOKED',
    'Đau bụng',
    '0961766816',
    true, // isGuest
    new Date(),
    new Date()
  );

  beforeEach(() => {
    mockAppointmentRepository = {
      findAll: jest.fn(),
      findById: jest.fn(),
      findByCode: jest.fn(),
      save: jest.fn(),
      countAll: jest.fn(),
      getDoctorAppointments: jest.fn().mockResolvedValue([]),
      nextCode: jest.fn().mockResolvedValue('LH261222-0001'),
    } as any;

    mockPatientRepository = {
      findAll: jest.fn(),
      findById: jest.fn(),
      findByPhone: jest.fn(),
      findAllByPhone: jest.fn().mockResolvedValue([]),
      findByCode: jest.fn(),
      findByCccd: jest.fn(),
      save: jest.fn(),
      delete: jest.fn(),
      countAll: jest.fn(),
      nextCode: jest.fn().mockResolvedValue('BN-2026-0001'),
    } as any;

    listAppointmentsUseCase = new ListAppointmentsUseCase(mockAppointmentRepository);
    getAppointmentUseCase = new GetAppointmentUseCase(mockAppointmentRepository);
    createAppointmentUseCase = new CreateAppointmentUseCase(mockAppointmentRepository, mockPatientRepository);
    updateAppointmentUseCase = new UpdateAppointmentUseCase(mockAppointmentRepository);
  });

  describe('CreateAppointmentUseCase', () => {
    const createDto = {
      patientId: 'patient-uuid-123',
      branchId: 'branch-uuid-1',
      doctorId: 'doctor-uuid-1',
      roomId: 'room-uuid-1',
      serviceId: 'service-uuid-1',
      appointmentDate: FUTURE_DATE,
      startTime: '08:30',
      endTime: '09:00',
      notes: 'Đau bụng',
      phone: '0961766816',
    };

    it('should successfully create a new appointment when patientId is provided (isGuest false)', async () => {
      mockAppointmentRepository.countAll.mockResolvedValue(0);
      mockAppointmentRepository.save.mockImplementation(async (d: any) => {
        return new Appointment(
          'appointment-uuid-1',
          d.appointmentCode,
          d.patientId,
          d.branchId,
          d.doctorId,
          d.roomId,
          d.serviceId,
          d.appointmentDate,
          d.startTime,
          d.endTime,
          d.status,
          d.notes,
          d.phone,
          d.isGuest,
          new Date(),
          new Date()
        );
      });

      const result = await createAppointmentUseCase.execute(createDto);

      expect(result.id).toBe('appointment-uuid-1');
      expect(result.patientId).toBe('patient-uuid-123');
      expect(result.isGuest).toBe(false);
    });

    it('should preserve symptomImages when creating an appointment', async () => {
      mockAppointmentRepository.countAll.mockResolvedValue(0);
      mockAppointmentRepository.save.mockImplementation(async (d: any) =>
        new Appointment(
          'appointment-img-1',
          d.appointmentCode,
          d.patientId,
          d.branchId,
          d.doctorId,
          d.roomId,
          d.serviceId,
          d.appointmentDate,
          d.startTime,
          d.endTime,
          d.status,
          d.notes,
          d.phone,
          d.isGuest,
          new Date(),
          new Date(),
          undefined,
          undefined,
          undefined,
          undefined,
          null,
          null,
          null,
          null,
          null,
          d.symptomImages,
        ),
      );

      const imgs = ['/uploads/symptoms/s1.jpg', '/uploads/symptoms/s2.png'];
      const result = await createAppointmentUseCase.execute({
        ...createDto,
        symptomImages: imgs,
      });

      expect(result.symptomImages).toEqual(imgs);
      expect(mockAppointmentRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ symptomImages: imgs }),
      );
    });

    it('should dynamically link and set isGuest true if patientId is omitted', async () => {
      const guestDto = { ...createDto, patientId: undefined };
      mockPatientRepository.findAllByPhone.mockResolvedValue([mockPatient]);
      mockAppointmentRepository.countAll.mockResolvedValue(0);
      mockAppointmentRepository.save.mockImplementation(async (d: any) => {
        return new Appointment(
          'appointment-uuid-1',
          d.appointmentCode,
          d.patientId,
          d.branchId,
          d.doctorId,
          d.roomId,
          d.serviceId,
          d.appointmentDate,
          d.startTime,
          d.endTime,
          d.status,
          d.notes,
          d.phone,
          d.isGuest,
          new Date(),
          new Date()
        );
      });

      const result = await createAppointmentUseCase.execute(guestDto);

      expect(result.patientId).toBe('patient-uuid-123');
      expect(result.isGuest).toBe(true);
    });
  });

  describe('Hình thức khám (visitMode)', () => {
    const base = {
      patientId: 'patient-uuid-123',
      branchId: 'branch-uuid-1',
      appointmentDate: FUTURE_DATE,
      startTime: '10:00',
      endTime: '10:30',
    };
    const echoSave = async (d: any) => new Appointment(
      'appt-mode', d.appointmentCode, d.patientId, d.branchId, d.doctorId, d.roomId, d.serviceId,
      d.appointmentDate, d.startTime, d.endTime, d.status, d.notes, d.phone, d.isGuest,
      new Date(), new Date(), undefined, undefined, undefined, undefined, null, null, null, null, null,
      d.symptomImages, d.visitMode,
    );

    it('lưu đúng hình thức khám người bệnh chọn', async () => {
      mockAppointmentRepository.save.mockImplementation(echoSave);
      const result = await createAppointmentUseCase.execute({ ...base, visitMode: 'HOME' });
      expect(mockAppointmentRepository.save).toHaveBeenCalledWith(expect.objectContaining({ visitMode: 'HOME' }));
      expect(result.visitMode).toBe('HOME');
    });

    it('không chọn hình thức => khám tại phòng khám', async () => {
      mockAppointmentRepository.save.mockImplementation(echoSave);
      const result = await createAppointmentUseCase.execute(base);
      expect(result.visitMode).toBe('CLINIC');
    });

    it('lọc danh sách theo hình thức khám', async () => {
      mockAppointmentRepository.findAll.mockResolvedValue([]);
      await listAppointmentsUseCase.execute({ visitMode: 'REMOTE' });
      expect(mockAppointmentRepository.findAll).toHaveBeenCalledWith({ visitMode: 'REMOTE' });
    });
  });

  describe('ListAppointmentsUseCase', () => {
    it('should retrieve appointments with isGuest mapping', async () => {
      mockAppointmentRepository.findAll.mockResolvedValue([mockAppointment]);

      const result = await listAppointmentsUseCase.execute({});

      expect(result[0].isGuest).toBe(true);
    });
  });

  describe('Guest booking with a phone shared by the family', () => {
    const guestDto = {
      branchId: 'branch-uuid-1',
      appointmentDate: FUTURE_DATE,
      startTime: '08:30',
      endTime: '09:00',
      phone: '0961766816',
    };
    const echoSave = async (d: any) =>
      new Appointment('appt-x', d.appointmentCode, d.patientId, d.branchId, null, null, null,
        d.appointmentDate, d.startTime, d.endTime, d.status, null, d.phone, d.isGuest);

    beforeEach(() => {
      mockAppointmentRepository.save.mockImplementation(echoSave);
      mockPatientRepository.save.mockImplementation(async (d: any) => ({ ...d, id: 'new-child' }) as any);
    });

    it('books for the family member whose name matches, ignoring accents and case', async () => {
      const child = { ...mockPatient, id: 'child-id', fullName: 'Nguyễn Bé Na' } as any;
      mockPatientRepository.findAllByPhone.mockResolvedValue([mockPatient, child]);

      const result = await createAppointmentUseCase.execute({ ...guestDto, patientFullName: 'nguyen be na' });

      expect(result.patientId).toBe('child-id');
      expect(mockPatientRepository.save).not.toHaveBeenCalled();
    });

    it('creates a new profile on the same phone when the name matches nobody', async () => {
      mockPatientRepository.findAllByPhone.mockResolvedValue([mockPatient]);

      const result = await createAppointmentUseCase.execute({ ...guestDto, patientFullName: 'Trần Thị Bà Nội' });

      expect(result.patientId).toBe('new-child');
      expect(mockPatientRepository.save).toHaveBeenCalledWith(
        expect.objectContaining({ phone: '0961766816', fullName: 'Trần Thị Bà Nội' }),
      );
    });

    it('does not guess between several family profiles when no name is given', async () => {
      mockPatientRepository.findAllByPhone.mockResolvedValue([mockPatient, { ...mockPatient, id: 'b' } as any]);

      const result = await createAppointmentUseCase.execute(guestDto);

      expect(result.patientId).toBe('new-child');
    });
  });

  describe('validateAppointmentSlot past date/time', () => {
    // 07:45 UTC = 14:45 giờ Việt Nam ngày 2026-12-15
    const now = new Date('2026-12-15T07:45:00Z');
    const slot = (appointmentDate: string, startTime: string) => ({
      appointmentDate,
      startTime,
      endTime: '23:59',
      doctorId: null,
    });

    it('rejects a time already passed today (clinic timezone)', async () => {
      await expect(
        validateAppointmentSlot(mockAppointmentRepository, slot('2026-12-15', '14:30'), undefined, { now }),
      ).rejects.toThrow(APPOINTMENT_MESSAGES.PAST_TIME);
    });

    it('accepts a later time today and rejects an earlier day', async () => {
      await expect(
        validateAppointmentSlot(mockAppointmentRepository, slot('2026-12-15', '15:00'), undefined, { now }),
      ).resolves.toBeUndefined();
      await expect(
        validateAppointmentSlot(mockAppointmentRepository, slot('2026-12-14', '15:00'), undefined, { now }),
      ).rejects.toThrow(APPOINTMENT_MESSAGES.PAST_DATE);
    });

    it('skips the past check when asked (editing without moving the slot)', async () => {
      await expect(
        validateAppointmentSlot(mockAppointmentRepository, slot('2026-12-15', '08:00'), undefined, {
          now,
          checkPast: false,
        }),
      ).resolves.toBeUndefined();
    });

    it('lets staff edit notes of an earlier slot today when the form resends the same date/time', async () => {
      const today = todayIsoDate();
      const earlyToday = Object.assign(
        Object.create(Object.getPrototypeOf(mockAppointment)),
        mockAppointment,
        { appointmentDate: today, startTime: '00:00', endTime: '00:30' },
      );
      mockAppointmentRepository.findById.mockResolvedValue(earlyToday);
      mockAppointmentRepository.getDoctorAppointments.mockResolvedValue([]);
      mockAppointmentRepository.save.mockImplementation(async (d: any) => d);

      await updateAppointmentUseCase.execute('appointment-uuid-1', {
        appointmentDate: today,
        startTime: '00:00',
        endTime: '00:30',
        notes: 'Bổ sung ghi chú',
      } as any);
      expect(mockAppointmentRepository.save).toHaveBeenCalled();
    });
  });

  describe('UpdateAppointmentUseCase status rules', () => {
    it('forbids a patient from changing the status (e.g. self-confirming)', async () => {
      mockAppointmentRepository.findById.mockResolvedValue(mockAppointment);

      await expect(
        updateAppointmentUseCase.execute('appointment-uuid-1', { status: 'CONFIRMED' } as any, { isPatient: true }),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(mockAppointmentRepository.save).not.toHaveBeenCalled();
    });
  });

  describe('CancelAppointmentUseCase', () => {
    let cancelUseCase: CancelAppointmentUseCase;
    const startsAt = appointmentStartsAt(FUTURE_DATE, '08:30');

    beforeEach(() => {
      cancelUseCase = new CancelAppointmentUseCase(mockAppointmentRepository);
      mockAppointmentRepository.findById.mockResolvedValue(mockAppointment);
      mockAppointmentRepository.save.mockImplementation(async (d: any) => d);
    });

    it('lets a patient cancel ahead of time and records who cancelled', async () => {
      const now = new Date(startsAt.getTime() - 3 * 60 * 60 * 1000);

      const result = await cancelUseCase.execute('appointment-uuid-1', { reason: 'Bận việc' }, { userId: 'u1', isPatient: true }, now);

      expect(result.status).toBe('CANCELLED');
      expect(result.cancelReason).toBe('Bận việc');
      expect(result.cancelledByPatient).toBe(true);
      expect(mockAppointmentRepository.save).toHaveBeenCalledWith(expect.objectContaining({ cancelledBy: 'u1', cancelledAt: now }));
    });

    it('refuses a patient cancellation less than the cutoff before the appointment', async () => {
      const now = new Date(startsAt.getTime() - 30 * 60 * 1000);

      await expect(
        cancelUseCase.execute('appointment-uuid-1', {}, { userId: 'u1', isPatient: true }, now),
      ).rejects.toThrow(new ConflictException(CANCEL_MESSAGES.TOO_LATE));
    });

    it('requires staff to give a reason', async () => {
      await expect(
        cancelUseCase.execute('appointment-uuid-1', { reason: '  ' }, { userId: 'staff', isPatient: false }),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('lets staff cancel close to the appointment time with a reason', async () => {
      const now = new Date(startsAt.getTime() - 5 * 60 * 1000);

      const result = await cancelUseCase.execute('appointment-uuid-1', { reason: 'Khách gọi báo bận' }, { userId: 'staff', isPatient: false }, now);

      expect(result.status).toBe('CANCELLED');
      expect(result.cancelledByPatient).toBe(false);
    });

    it('cannot cancel an appointment that was already checked in', async () => {
      mockAppointmentRepository.findById.mockResolvedValue({ ...mockAppointment, status: 'CHECKED_IN' } as any);

      await expect(
        cancelUseCase.execute('appointment-uuid-1', { reason: 'x' }, { userId: 'staff', isPatient: false }),
      ).rejects.toThrow(new ConflictException(CANCEL_MESSAGES.NOT_CANCELLABLE));
    });

    it('reads the appointment start in clinic time (UTC+7)', () => {
      expect(appointmentStartsAt('2026-12-16', '08:30').toISOString()).toBe('2026-12-16T01:30:00.000Z');
    });
  });
});
