import { Inject, Injectable, NotFoundException, ConflictException, BadRequestException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Appointment } from '../../domain/entities/appointment.model';
import type { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import type { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { IPatientRepositoryToken, patientCodePrefix } from './patient.use-cases';
import { CreateAppointmentDto, UpdateAppointmentDto, AppointmentResponseDto } from '../dtos/appointment.dto';
import {
  APPOINTMENT_ACTIVE_STATUSES,
  APPOINTMENT_STATUS,
  CODE_PREFIX,
  PATIENT_GENDER,
} from '../../../../common/constants/workflow.constants';
import {
  retryOnUniqueViolation,
  timeRangesOverlap,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';

export const IAppointmentRepositoryToken = 'IAppointmentRepository';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const APPOINTMENT_MESSAGES = {
  INVALID_TIME: 'Giờ hẹn không hợp lệ (định dạng HH:mm)',
  END_BEFORE_START: 'Giờ kết thúc phải sau giờ bắt đầu',
  PAST_DATE: 'Không thể đặt lịch cho ngày đã qua',
  DOCTOR_SLOT_TAKEN: 'Bác sĩ đã có lịch hẹn trùng khung giờ này, vui lòng chọn giờ khác',
  GUEST_PHONE_REQUIRED: 'Số điện thoại liên hệ là bắt buộc khi đặt lịch vãng lai',
  NOT_EDITABLE: 'Không thể chỉnh sửa lịch hẹn đã tiếp nhận hoặc đã hủy',
} as const;

const DEFAULT_GUEST_NAME = 'Khách vãng lai';

/**
 * Kiểm tra khung giờ và trùng lịch bác sĩ (bỏ qua lịch đã hủy và chính lịch đang sửa).
 * Ngày hẹn so với hôm nay theo cùng quy ước UTC như phần còn lại của hệ thống.
 */
export async function validateAppointmentSlot(
  repository: IAppointmentRepository,
  slot: { doctorId?: string | null; appointmentDate: string; startTime: string; endTime: string },
  excludeAppointmentId?: string,
): Promise<void> {
  if (!TIME_PATTERN.test(slot.startTime) || !TIME_PATTERN.test(slot.endTime)) {
    throw new BadRequestException(APPOINTMENT_MESSAGES.INVALID_TIME);
  }
  if (slot.endTime <= slot.startTime) {
    throw new BadRequestException(APPOINTMENT_MESSAGES.END_BEFORE_START);
  }
  if (slot.appointmentDate.slice(0, 10) < todayIsoDate()) {
    throw new BadRequestException(APPOINTMENT_MESSAGES.PAST_DATE);
  }
  if (!slot.doctorId) return;

  const sameDay = await repository.getDoctorAppointments(slot.doctorId, slot.appointmentDate);
  const conflict = sameDay.some(
    (other) =>
      other.id !== excludeAppointmentId &&
      other.status !== APPOINTMENT_STATUS.CANCELLED &&
      timeRangesOverlap(slot.startTime, slot.endTime, other.startTime, other.endTime),
  );
  if (conflict) {
    throw new ConflictException(APPOINTMENT_MESSAGES.DOCTOR_SLOT_TAKEN);
  }
}

@Injectable()
export class ListAppointmentsUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(filters: { patientId?: string; branchId?: string; doctorId?: string; date?: string; status?: string; phone?: string; startDate?: string; endDate?: string }): Promise<AppointmentResponseDto[]> {
    const list = await this.repository.findAll(filters);
    return list.map(this.mapToDto);
  }

  private mapToDto(model: Appointment): AppointmentResponseDto {
    return {
      id: model.id,
      appointmentCode: model.appointmentCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      doctorId: model.doctorId,
      doctor: model.doctor,
      roomId: model.roomId,
      room: model.room,
      serviceId: model.serviceId,
      service: model.service,
      specialtyId: model.specialtyId || null,
      appointmentDate: model.appointmentDate,
      startTime: model.startTime,
      endTime: model.endTime,
      status: model.status,
      notes: model.notes,
      phone: model.phone,
      isGuest: model.isGuest,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class GetAppointmentUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(id: string): Promise<AppointmentResponseDto> {
    const appointment = await this.repository.findById(id);
    if (!appointment) {
      throw new NotFoundException('Không tìm thấy lịch hẹn');
    }
    return this.mapToDto(appointment);
  }

  private mapToDto(model: Appointment): AppointmentResponseDto {
    return {
      id: model.id,
      appointmentCode: model.appointmentCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      doctorId: model.doctorId,
      doctor: model.doctor,
      roomId: model.roomId,
      room: model.room,
      serviceId: model.serviceId,
      service: model.service,
      specialtyId: model.specialtyId || null,
      appointmentDate: model.appointmentDate,
      startTime: model.startTime,
      endTime: model.endTime,
      status: model.status,
      notes: model.notes,
      phone: model.phone,
      isGuest: model.isGuest,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class CreateAppointmentUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
    @Inject(IPatientRepositoryToken)
    private readonly patientRepository: IPatientRepository,
  ) {}

  async execute(dto: CreateAppointmentDto): Promise<AppointmentResponseDto> {
    await validateAppointmentSlot(this.repository, dto);

    let patientId = dto.patientId;
    const isGuest = !patientId;

    // Resolve patientId if not provided (guest booking flow)
    if (!patientId) {
      if (!dto.phone) {
        throw new ConflictException(APPOINTMENT_MESSAGES.GUEST_PHONE_REQUIRED);
      }

      // Check if patient with this phone number already exists
      const existingPatient = await this.patientRepository.findByPhone(dto.phone);
      if (existingPatient) {
        patientId = existingPatient.id;
      } else {
        // Auto-create a new patient profile
        const guestPhone = dto.phone;
        const newPatient = await retryOnUniqueViolation(async () => this.patientRepository.save({
          patientCode: await this.patientRepository.nextCode(patientCodePrefix()),
          fullName: dto.patientFullName || DEFAULT_GUEST_NAME,
          dob: dto.patientDob || null,
          gender: PATIENT_GENDER.OTHER,
          phone: guestPhone,
          email: null,
          address: null,
          cccd: null,
          guardianName: null,
          guardianPhone: null,
          guardianRelation: null,
          avatarUrl: null,
        }));
        patientId = newPatient.id;
      }
    }

    // Mã lịch hẹn theo ngày hẹn, sinh lại nếu trùng do đặt đồng thời
    const codePrefix = `${CODE_PREFIX.APPOINTMENT}${toShortDate(dto.appointmentDate.slice(0, 10))}-`;
    const newAppointment = await retryOnUniqueViolation(async () => this.repository.save({
      appointmentCode: await this.repository.nextCode(codePrefix),
      patientId,
      branchId: dto.branchId,
      doctorId: dto.doctorId || null,
      roomId: dto.roomId || null,
      serviceId: dto.serviceId || null,
      specialtyId: dto.specialtyId || null,
      appointmentDate: dto.appointmentDate,
      startTime: dto.startTime,
      endTime: dto.endTime,
      status: APPOINTMENT_STATUS.BOOKED,
      notes: dto.notes || null,
      phone: dto.phone || null,
      isGuest,
    }));

    return this.mapToDto(newAppointment);
  }

  private mapToDto(model: Appointment): AppointmentResponseDto {
    return {
      id: model.id,
      appointmentCode: model.appointmentCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      doctorId: model.doctorId,
      doctor: model.doctor,
      roomId: model.roomId,
      room: model.room,
      serviceId: model.serviceId,
      service: model.service,
      specialtyId: model.specialtyId || null,
      appointmentDate: model.appointmentDate,
      startTime: model.startTime,
      endTime: model.endTime,
      status: model.status,
      notes: model.notes,
      phone: model.phone,
      isGuest: model.isGuest,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class UpdateAppointmentUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(id: string, dto: UpdateAppointmentDto): Promise<AppointmentResponseDto> {
    const appointment = await this.repository.findById(id);
    if (!appointment) {
      throw new NotFoundException('Không tìm thấy lịch hẹn');
    }

    if (!APPOINTMENT_ACTIVE_STATUSES.includes(appointment.status)) {
      throw new ConflictException(APPOINTMENT_MESSAGES.NOT_EDITABLE);
    }

    const slotChanged =
      dto.doctorId !== undefined ||
      dto.appointmentDate !== undefined ||
      dto.startTime !== undefined ||
      dto.endTime !== undefined;
    if (slotChanged) {
      await validateAppointmentSlot(
        this.repository,
        {
          doctorId: dto.doctorId !== undefined ? dto.doctorId : appointment.doctorId,
          appointmentDate: dto.appointmentDate ?? appointment.appointmentDate,
          startTime: dto.startTime ?? appointment.startTime,
          endTime: dto.endTime ?? appointment.endTime,
        },
        appointment.id,
      );
    }

    const updated = await this.repository.save({
      ...appointment,
      ...dto,
    });

    return this.mapToDto(updated);
  }

  private mapToDto(model: Appointment): AppointmentResponseDto {
    return {
      id: model.id,
      appointmentCode: model.appointmentCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      doctorId: model.doctorId,
      doctor: model.doctor,
      roomId: model.roomId,
      room: model.room,
      serviceId: model.serviceId,
      service: model.service,
      specialtyId: model.specialtyId || null,
      appointmentDate: model.appointmentDate,
      startTime: model.startTime,
      endTime: model.endTime,
      status: model.status,
      notes: model.notes,
      phone: model.phone,
      isGuest: model.isGuest,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}
