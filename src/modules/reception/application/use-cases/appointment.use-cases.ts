import { Inject, Injectable, NotFoundException, ConflictException, BadRequestException, ForbiddenException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Appointment } from '../../domain/entities/appointment.model';
import type { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import type { IPatientRepository } from '../../domain/repositories/patient.repository.interface';
import { IPatientRepositoryToken, patientCodePrefix, normalizePersonName } from './patient.use-cases';
import type { Patient } from '../../domain/entities/patient.model';
import { CreateAppointmentDto, UpdateAppointmentDto, AppointmentResponseDto, CancelAppointmentDto, DoctorBusySlotsQueryDto, BusySlotDto } from '../dtos/appointment.dto';
import {
  APPOINTMENT_ACTIVE_STATUSES,
  APPOINTMENT_STATUS,
  CODE_PREFIX,
  PATIENT_GENDER,
  VISIT_MODE,
} from '../../../../common/constants/workflow.constants';
import {
  retryOnUniqueViolation,
  timeRangesOverlap,
  todayIsoDate,
  toShortDate,
  nowClinicTime,
} from '../../../../common/database/sequence.helpers';

export const IAppointmentRepositoryToken = 'IAppointmentRepository';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const APPOINTMENT_MESSAGES = {
  INVALID_TIME: 'Giờ hẹn không hợp lệ (định dạng HH:mm)',
  END_BEFORE_START: 'Giờ kết thúc phải sau giờ bắt đầu',
  PAST_DATE: 'Không thể đặt lịch cho ngày đã qua',
  PAST_TIME: 'Giờ hẹn hôm nay đã qua, vui lòng chọn giờ muộn hơn',
  DOCTOR_SLOT_TAKEN: 'Bác sĩ đã có lịch hẹn trùng khung giờ này, vui lòng chọn giờ khác',
  GUEST_PHONE_REQUIRED: 'Số điện thoại liên hệ là bắt buộc khi đặt lịch vãng lai',
  NOT_EDITABLE: 'Không thể chỉnh sửa lịch hẹn đã tiếp nhận hoặc đã hủy',
} as const;

const DEFAULT_GUEST_NAME = 'Khách vãng lai';

/** Bệnh nhân chỉ được tự hủy trên app trước giờ hẹn ít nhất ngần này phút. */
export const PATIENT_CANCEL_CUTOFF_MINUTES = 60;

export const CANCEL_MESSAGES = {
  NOT_CANCELLABLE: 'Chỉ hủy được lịch hẹn đang chờ khám (chưa tiếp nhận, chưa hủy)',
  TOO_LATE: `Chỉ hủy được trên app trước giờ hẹn ít nhất ${PATIENT_CANCEL_CUTOFF_MINUTES} phút. Vui lòng gọi hotline phòng khám.`,
  REASON_REQUIRED: 'Vui lòng nhập lý do hủy lịch',
  PATIENT_STATUS_FORBIDDEN: 'Bệnh nhân không được tự đổi trạng thái lịch hẹn',
} as const;

export function mapAppointmentToDto(model: Appointment): AppointmentResponseDto {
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
    symptomImages: model.symptomImages ?? [],
    visitMode: model.visitMode ?? VISIT_MODE.CLINIC,
    phone: model.phone,
    isGuest: model.isGuest,
    cancelReason: model.cancelReason ?? null,
    cancelledAt: model.cancelledAt ?? null,
    cancelledByPatient: model.cancelledByPatient ?? null,
    createdAt: model.createdAt!,
    updatedAt: model.updatedAt!,
  };
}

/** Thời điểm bắt đầu lịch hẹn theo giờ phòng khám (UTC+7, không có giờ mùa hè). */
export function appointmentStartsAt(appointmentDate: string | Date, startTime: string): Date {
  const date = appointmentDate instanceof Date
    ? todayIsoDate(appointmentDate)
    : String(appointmentDate).slice(0, 10);
  return new Date(`${date}T${startTime}:00+07:00`);
}

/**
 * Kiểm tra khung giờ và trùng lịch bác sĩ (bỏ qua lịch đã hủy và chính lịch đang sửa).
 * Ngày/giờ hẹn so với thời điểm hiện tại theo múi giờ phòng khám (Asia/Ho_Chi_Minh).
 */
export async function validateAppointmentSlot(
  repository: IAppointmentRepository,
  slot: { doctorId?: string | null; appointmentDate: string; startTime: string; endTime: string },
  excludeAppointmentId?: string,
  options: { now?: Date; checkPast?: boolean } = {},
): Promise<void> {
  const { now = new Date(), checkPast = true } = options;
  if (!TIME_PATTERN.test(slot.startTime) || !TIME_PATTERN.test(slot.endTime)) {
    throw new BadRequestException(APPOINTMENT_MESSAGES.INVALID_TIME);
  }
  if (slot.endTime <= slot.startTime) {
    throw new BadRequestException(APPOINTMENT_MESSAGES.END_BEFORE_START);
  }
  if (checkPast) {
    const today = todayIsoDate(now);
    const day = slot.appointmentDate.slice(0, 10);
    if (day < today) {
      throw new BadRequestException(APPOINTMENT_MESSAGES.PAST_DATE);
    }
    if (day === today && slot.startTime < nowClinicTime(now)) {
      throw new BadRequestException(APPOINTMENT_MESSAGES.PAST_TIME);
    }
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

  async execute(filters: { patientId?: string; branchId?: string; branchIds?: string[]; doctorId?: string; date?: string; status?: string; phone?: string; startDate?: string; endDate?: string; visitMode?: string }): Promise<AppointmentResponseDto[]> {
    const list = await this.repository.findAll(filters);
    return list.map(mapAppointmentToDto);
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
    return mapAppointmentToDto(appointment);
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

      // Cả gia đình có thể dùng chung SĐT: ưu tiên hồ sơ trùng họ tên; không nhập tên và SĐT
      // chỉ có 1 hồ sơ thì dùng hồ sơ đó; còn lại tạo hồ sơ mới cho người được đặt lịch.
      const existingPatient = pickPatientForGuestBooking(
        await this.patientRepository.findAllByPhone(dto.phone),
        dto.patientFullName,
      );
      if (existingPatient) {
        patientId = existingPatient.id;
      } else {
        const guestPhone = dto.phone;
        const newPatient = await retryOnUniqueViolation(async () => this.patientRepository.save({
          patientCode: await this.patientRepository.nextCode(patientCodePrefix()),
          fullName: dto.patientFullName?.trim() || DEFAULT_GUEST_NAME,
          dob: dto.patientDob || null,
          gender: dto.patientGender || PATIENT_GENDER.OTHER,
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
      symptomImages: (dto.symptomImages ?? []).map((u) => u.trim()).filter(Boolean),
      visitMode: dto.visitMode ?? VISIT_MODE.CLINIC,
      phone: dto.phone || null,
      isGuest,
    }));

    return mapAppointmentToDto(newAppointment);
  }

}

@Injectable()
export class UpdateAppointmentUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(
    id: string,
    dto: UpdateAppointmentDto,
    actor: { isPatient: boolean } = { isPatient: false },
  ): Promise<AppointmentResponseDto> {
    const appointment = await this.repository.findById(id);
    if (!appointment) {
      throw new NotFoundException('Không tìm thấy lịch hẹn');
    }

    if (!APPOINTMENT_ACTIVE_STATUSES.includes(appointment.status)) {
      throw new ConflictException(APPOINTMENT_MESSAGES.NOT_EDITABLE);
    }

    // Bệnh nhân không tự xác nhận lịch; hủy đi qua CancelAppointmentUseCase
    if (actor.isPatient && dto.status !== undefined && dto.status !== appointment.status) {
      throw new ForbiddenException(CANCEL_MESSAGES.PATIENT_STATUS_FORBIDDEN);
    }

    const slotChanged =
      dto.doctorId !== undefined ||
      dto.appointmentDate !== undefined ||
      dto.startTime !== undefined ||
      dto.endTime !== undefined;
    if (slotChanged) {
      // Form sửa thường gửi lại cả ngày/giờ cũ: chỉ chặn "giờ đã qua" khi thực sự dời lịch
      const timeMoved =
        (dto.appointmentDate !== undefined &&
          dto.appointmentDate.slice(0, 10) !== appointment.appointmentDate.slice(0, 10)) ||
        (dto.startTime !== undefined && dto.startTime !== appointment.startTime);
      await validateAppointmentSlot(
        this.repository,
        {
          doctorId: dto.doctorId !== undefined ? dto.doctorId : appointment.doctorId,
          appointmentDate: dto.appointmentDate ?? appointment.appointmentDate,
          startTime: dto.startTime ?? appointment.startTime,
          endTime: dto.endTime ?? appointment.endTime,
        },
        appointment.id,
        { checkPast: timeMoved },
      );
    }

    const updated = await this.repository.save({
      ...appointment,
      ...dto,
    });

    return mapAppointmentToDto(updated);
  }

}

/** Chọn hồ sơ có sẵn cho lượt đặt lịch nhanh theo SĐT (SĐT có thể dùng chung cả gia đình). */
export function pickPatientForGuestBooking(candidates: Patient[], fullName?: string | null): Patient | null {
  if (candidates.length === 0) return null;
  const wanted = normalizePersonName(fullName);
  if (wanted) {
    return candidates.find((p) => normalizePersonName(p.fullName) === wanted) ?? null;
  }
  return candidates.length === 1 ? candidates[0] : null;
}

export interface CancelActor {
  userId: string | null;
  isPatient: boolean;
}

@Injectable()
export class CancelAppointmentUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(id: string, dto: CancelAppointmentDto, actor: CancelActor, now: Date = new Date()): Promise<AppointmentResponseDto> {
    const appointment = await this.repository.findById(id);
    if (!appointment) {
      throw new NotFoundException('Không tìm thấy lịch hẹn');
    }
    if (!APPOINTMENT_ACTIVE_STATUSES.includes(appointment.status)) {
      throw new ConflictException(CANCEL_MESSAGES.NOT_CANCELLABLE);
    }

    const reason = dto.reason?.trim() || null;
    if (actor.isPatient) {
      const startsAt = appointmentStartsAt(appointment.appointmentDate, appointment.startTime);
      if (startsAt.getTime() - now.getTime() < PATIENT_CANCEL_CUTOFF_MINUTES * 60_000) {
        throw new ConflictException(CANCEL_MESSAGES.TOO_LATE);
      }
    } else if (!reason) {
      throw new BadRequestException(CANCEL_MESSAGES.REASON_REQUIRED);
    }

    const updated = await this.repository.save({
      ...appointment,
      status: APPOINTMENT_STATUS.CANCELLED,
      cancelReason: reason,
      cancelledAt: now,
      cancelledBy: actor.userId,
      cancelledByPatient: actor.isPatient,
    });
    return mapAppointmentToDto(updated);
  }
}


/**
 * Khung giờ bận của bác sĩ trong ngày (công khai cho app bệnh nhân hiển thị "đã kín").
 * Bận = lịch hẹn chưa hủy, đúng quy tắc trùng lịch của validateAppointmentSlot. Không trả thông tin bệnh nhân.
 */
@Injectable()
export class GetDoctorBusySlotsUseCase {
  constructor(
    @Inject(IAppointmentRepositoryToken)
    private readonly repository: IAppointmentRepository,
  ) {}

  async execute(query: DoctorBusySlotsQueryDto): Promise<BusySlotDto[]> {
    const appointments = await this.repository.getDoctorAppointments(query.doctorId, query.date);
    return appointments
      .filter((appointment) => appointment.status !== APPOINTMENT_STATUS.CANCELLED)
      .filter((appointment) => !query.branchId || appointment.branchId === query.branchId)
      .map((appointment) => ({ startTime: appointment.startTime, endTime: appointment.endTime }))
      .sort((a, b) => a.startTime.localeCompare(b.startTime));
  }
}
