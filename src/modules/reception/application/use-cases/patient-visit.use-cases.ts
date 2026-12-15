import { Inject, Injectable, NotFoundException, BadRequestException, ConflictException, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository, In, Like } from 'typeorm';
import { PatientVisit } from '../../domain/entities/patient-visit.model';
import type { IPatientVisitRepository } from '../../domain/repositories/patient-visit.repository.interface';
import type { IAppointmentRepository } from '../../domain/repositories/appointment.repository.interface';
import { StaffAttendanceOrmEntity } from '../../../engine/infrastructure/database/staff-attendance.entity';
import { StaffAssignmentOrmEntity } from '../../../org/infrastructure/database/staff-assignment.entity';
import { RoomOrmEntity } from '../../../org/infrastructure/database/room.entity';
import { RoomServiceCapabilityOrmEntity } from '../../../org/infrastructure/database/room-service-capability.entity';
import { OrderItem } from '../../../billing/domain/entities/order-item.model';
import { PatientVisitOrmEntity } from '../../infrastructure/database/patient-visit.entity';
import { AppointmentOrmEntity } from '../../infrastructure/database/appointment.entity';
import { OrderOrmEntity } from '../../../billing/infrastructure/database/order.entity';
import { OrderItemOrmEntity } from '../../../billing/infrastructure/database/order-item.entity';
import { ServiceOrmEntity } from '../../../medical/infrastructure/database/service.entity';
import { resolveActivePrice } from '../../../billing/domain/services/service-pricing';
import { CheckInDto, UpdateVitalSignsDto, TransferRoomDto, PatientVisitResponseDto, VisitServicesResponseDto } from '../dtos/patient-visit.dto';
import type { IOrderRepository } from '../../../billing/domain/repositories/order.repository.interface';
import { IOrderRepositoryToken } from '../../../billing/application/use-cases/list-orders.use-case';
import {
  APPOINTMENT_STATUS,
  ORDER_ITEM_STATUS,
  PATIENT_VISIT_STATUS,
  ROOM_TYPE,
  STAFF_ATTENDANCE_STATUS,
  STAFF_TITLE,
  VISIT_PRIORITY,
  APPOINTMENT_ACTIVE_STATUSES,
  CODE_PREFIX,
  COORDINATION_ROOM,
  ORDER_STATUS,
  QUEUE_CODE_PREFIX,
  VISIT_TERMINAL_STATUSES,
  CLINIC_TIMEZONE,
  ORDER_ITEM_RESULT_STATUS,
} from '../../../../common/constants/workflow.constants';
import {
  acquireTransactionLock,
  localDateTime,
  nextSequenceCode,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';
import {
  hasUnfinishedItems,
  hasUnpaidActiveItems,
  isItemFinished,
  canCloseAfterExam,
  resolveDefaultTransferStatus,
  validateTransfer,
} from '../../../../common/domain/visit-status.policy';
import { buildVisitClinicalSummary } from '../../../clinical/domain/policies/medical-record.policy';

export const IPatientVisitRepositoryToken = 'IPatientVisitRepository';
export const IAppointmentRepositoryToken = 'IAppointmentRepository';

export const CHECK_IN_MESSAGES = {
  APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch hẹn',
  APPOINTMENT_OTHER_PATIENT: 'Lịch hẹn không thuộc bệnh nhân này',
  APPOINTMENT_OTHER_BRANCH: 'Lịch hẹn thuộc chi nhánh khác',
  APPOINTMENT_NOT_ACTIVE: 'Lịch hẹn đã được tiếp nhận hoặc đã hủy',
  APPOINTMENT_NOT_TODAY: 'Chỉ check-in được lịch hẹn của ngày hôm nay',
  APPOINTMENT_ALREADY_CHECKED_IN: 'Lịch hẹn này đã được check-in',
  SERVICE_NOT_FOUND: 'Không tìm thấy dịch vụ khám',
} as const;

/** Số lượng mặc định của dịch vụ khám ban đầu. */
const INITIAL_SERVICE_QUANTITY = 1;

const queueCodePrefixFor = (priorityLevel: string): string =>
  priorityLevel === VISIT_PRIORITY.EMERGENCY
    ? QUEUE_CODE_PREFIX.EMERGENCY
    : priorityLevel === VISIT_PRIORITY.PRIORITY
      ? QUEUE_CODE_PREFIX.PRIORITY
      : QUEUE_CODE_PREFIX.REGULAR;

export function mapVisitToDto(model: PatientVisit): PatientVisitResponseDto {
  // Tóm tắt lâm sàng chỉ lấy từ bệnh án ĐÃ HOÀN TẤT (repository gắn kèm khi tải lượt khám).
  const { diagnosis, advice, prescriptions } = buildVisitClinicalSummary(
    (model as any).medicalRecord,
    (model as any).prescription,
  );

  return {
    id: model.id,
    visitCode: model.visitCode,
    patientId: model.patientId,
    patient: model.patient,
    branchId: model.branchId,
    branch: model.branch,
    appointmentId: model.appointmentId,
    appointment: (model as any).appointment,
    currentRoomId: model.currentRoomId,
    currentRoom: model.currentRoom,
    currentDoctorId: model.currentDoctorId,
    currentDoctor: model.currentDoctor,
    currentNurseId: model.currentNurseId,
    currentNurse: model.currentNurse,
    queueNumber: model.queueNumber,
    priorityLevel: model.priorityLevel,
    queueCode: model.queueCode,
    status: model.status,
    reason: model.reason,
    pulse: model.pulse,
    bloodPressure: model.bloodPressure,
    temperature: model.temperature,
    weight: model.weight,
    height: model.height,
    spo2: model.spo2 ?? null,
    diagnosis,
    advice,
    prescriptions,
    order: (model as any).order,
    createdAt: model.createdAt!,
    updatedAt: model.updatedAt!,
  };
}

@Injectable()
export class ListPatientVisitsUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
  ) {}

  async execute(filters: {
    branchId?: string;
    branchIds?: string[];
    roomId?: string;
    status?: string;
    date?: string;
    startDate?: string;
    endDate?: string;
    doctorId?: string;
    serviceId?: string;
    patientId?: string;
  }): Promise<PatientVisitResponseDto[]> {
    const list = await this.repository.findAll(filters);
    return list.map(this.mapToDto);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return mapVisitToDto(model);
  }
}

@Injectable()
export class GetPatientVisitUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
  ) {}

  async execute(id: string): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }
    return this.mapToDto(visit);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return mapVisitToDto(model);
  }
}

const SERVICE_ROOM_STAFF_TITLES: readonly string[] = [
  STAFF_TITLE.DOCTOR,
  STAFF_TITLE.TECHNICIAN,
  STAFF_TITLE.NURSE,
];

async function validateRoomAndStaffOnDuty(
  attendanceRepository: Repository<StaffAttendanceOrmEntity>,
  staffAssignmentRepository: Repository<StaffAssignmentOrmEntity>,
  roomRepository: Repository<RoomOrmEntity> | undefined,
  branchId: string,
  roomId?: string,
  doctorId?: string,
): Promise<void> {
  const today = todayIsoDate();

  let isClinicRoom = true;
  if (roomId && roomRepository) {
    const room = await roomRepository.findOne({ where: { id: roomId } });
    if (room && room.type !== ROOM_TYPE.CLINIC) {
      isClinicRoom = false;
    }
  }
  const allowedTitles: readonly string[] = isClinicRoom ? [STAFF_TITLE.DOCTOR] : SERVICE_ROOM_STAFF_TITLES;

  if (doctorId) {
    const docAttendance = await attendanceRepository.findOne({
      where: {
        staffId: doctorId,
        branchId,
        date: today,
        status: STAFF_ATTENDANCE_STATUS.CHECKED_IN,
      },
      relations: { staff: true },
    });
    if (!docAttendance || !docAttendance.staff || !allowedTitles.includes(docAttendance.staff.title)) {
      throw new BadRequestException('Bác sĩ yêu cầu không có lịch trực hoặc chưa check-in hôm nay tại chi nhánh này');
    }
    if (docAttendance.isAcceptingPatients === false) {
      throw new BadRequestException('Bác sĩ yêu cầu hiện không nhận thêm bệnh nhân mới');
    }
  }

  if (roomId) {
    const assignments = await staffAssignmentRepository.find({
      where: { roomId, branchId },
    });
    const staffIds = assignments.map((a) => a.staffId);

    if (staffIds.length === 0) {
      throw new BadRequestException('Phòng khám này hiện chưa được phân công nhân sự nào');
    }

    const activeAttendances = await attendanceRepository.find({
      where: {
        staffId: In(staffIds),
        branchId,
        date: today,
        status: STAFF_ATTENDANCE_STATUS.CHECKED_IN,
      },
      relations: { staff: true },
    });

    const activeEligible = activeAttendances.filter(
      (a) => a.staff && allowedTitles.includes(a.staff.title),
    );

    if (activeEligible.length === 0) {
      throw new BadRequestException(
        isClinicRoom
          ? 'Phòng khám được chọn hiện không có bác sĩ nào đang hoạt động (chưa check-in hoặc đã check-out)'
          : 'Phòng thực hiện được chọn hiện không có nhân sự chuyên môn nào đang trực (chưa check-in hoặc đã check-out)',
      );
    }

    const acceptingStaff = activeEligible.filter(
      (a) => a.isAcceptingPatients !== false,
    );

    if (acceptingStaff.length === 0) {
      throw new BadRequestException('Phòng khám này hiện đã dừng nhận bệnh nhân mới (Bác sĩ đã bật cờ ngưng nhận bệnh)');
    }
  }
}

@Injectable()
export class CheckInUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly visitRepository: IPatientVisitRepository,
    @Inject(IAppointmentRepositoryToken)
    private readonly appointmentRepository: IAppointmentRepository,
    @InjectRepository(StaffAttendanceOrmEntity)
    private readonly attendanceRepository: Repository<StaffAttendanceOrmEntity>,
    @InjectRepository(StaffAssignmentOrmEntity)
    private readonly staffAssignmentRepository: Repository<StaffAssignmentOrmEntity>,
    private readonly dataSource: DataSource,
    @Optional()
    @InjectRepository(RoomOrmEntity)
    private readonly roomRepository?: Repository<RoomOrmEntity>,
  ) {}

  private async validateRoomAndDoctor(
    branchId: string,
    roomId?: string,
    doctorId?: string,
  ): Promise<void> {
    await validateRoomAndStaffOnDuty(
      this.attendanceRepository,
      this.staffAssignmentRepository,
      this.roomRepository,
      branchId,
      roomId,
      doctorId,
    );
  }

  async execute(dto: CheckInDto): Promise<PatientVisitResponseDto> {
    const today = todayIsoDate();

    // 0. Validate Room and Doctor checked-in status
    if (dto.currentRoomId || dto.currentDoctorId) {
      await this.validateRoomAndDoctor(dto.branchId, dto.currentRoomId, dto.currentDoctorId);
    }

    const visit = await this.dataSource.transaction(async (manager) => {
      // Tuần tự hóa check-in theo chi nhánh/ngày => số thứ tự & mã không bị trùng
      await acquireTransactionLock(manager, `checkin:${dto.branchId}:${today}`);

      // 1. Lịch hẹn (nếu có) phải đúng bệnh nhân, chi nhánh, ngày (giờ phòng khám) và còn hiệu lực
      const appointment = dto.appointmentId
        ? await this.checkInAppointment(manager, dto, localDateTime(CLINIC_TIMEZONE).date)
        : null;
      // Bác sĩ dự kiến: theo yêu cầu, hoặc bác sĩ đã đặt trong lịch hẹn
      const intendedDoctorId = dto.currentDoctorId || appointment?.doctorId || null;
      const initialServiceId = dto.serviceId || appointment?.serviceId || null;

      // 2. Số thứ tự & mã hàng đợi trong ngày của chi nhánh
      const priorityLevel = dto.priorityLevel || VISIT_PRIORITY.REGULAR;
      const queueNumber = await this.nextQueueNumber(manager, dto.branchId, today);
      const queueCode = await this.nextQueueCode(manager, dto.branchId, today, priorityLevel);

      // 3. Mã lượt khám theo ngày
      const visitCode = await nextSequenceCode(
        manager,
        PatientVisitOrmEntity,
        'visitCode',
        `${CODE_PREFIX.VISIT}${toShortDate(today)}-`,
      );

      const savedVisit = await manager.save(
        manager.create(PatientVisitOrmEntity, {
          visitCode,
          patientId: dto.patientId,
          branchId: dto.branchId,
          appointmentId: dto.appointmentId || null,
          currentRoomId: dto.currentRoomId || null,
          currentDoctorId: intendedDoctorId,
          currentNurseId: null,
          queueNumber,
          priorityLevel,
          queueCode,
          status: PATIENT_VISIT_STATUS.ADMITTED,
          reason: dto.reason || null,
          pulse: dto.pulse || null,
          bloodPressure: dto.bloodPressure || null,
          temperature: dto.temperature || null,
          weight: dto.weight || null,
          height: dto.height || null,
        }),
      );

      // 4. Tạo sẵn đơn dịch vụ cho lượt khám (thay cho việc GET /orders/by-visit tự tạo)
      const orderCode = await nextSequenceCode(
        manager,
        OrderOrmEntity,
        'orderCode',
        `${CODE_PREFIX.ORDER}${toShortDate(today)}-`,
      );
      const initialPrice = initialServiceId ? await this.resolveInitialServicePrice(manager, initialServiceId) : 0;
      const savedOrder = await manager.save(
        manager.create(OrderOrmEntity, {
          orderCode,
          visitId: savedVisit.id,
          patientId: dto.patientId,
          status: ORDER_STATUS.PENDING,
          totalAmount: initialPrice * INITIAL_SERVICE_QUANTITY,
        }),
      );

      // 5. Dịch vụ khám đã đặt (lịch hẹn) hoặc được chọn khi tiếp đón => thu ngân thu phí khám
      if (initialServiceId) {
        await manager.save(
          manager.create(OrderItemOrmEntity, {
            orderId: savedOrder.id,
            serviceId: initialServiceId,
            quantity: INITIAL_SERVICE_QUANTITY,
            price: initialPrice,
            status: ORDER_ITEM_STATUS.PENDING,
            isPaid: false,
          }),
        );
      }

      return savedVisit;
    });

    return mapVisitToDto(visit as unknown as PatientVisit);
  }

  private async resolveInitialServicePrice(manager: EntityManager, serviceId: string): Promise<number> {
    const service = await manager.findOne(ServiceOrmEntity, { where: { id: serviceId }, relations: { prices: true } });
    if (!service) {
      throw new NotFoundException(CHECK_IN_MESSAGES.SERVICE_NOT_FOUND);
    }
    return resolveActivePrice(service.prices ?? [], new Date());
  }

  private async checkInAppointment(
    manager: EntityManager,
    dto: CheckInDto,
    today: string,
  ): Promise<AppointmentOrmEntity> {
    const appointment = await manager.findOne(AppointmentOrmEntity, {
      where: { id: dto.appointmentId },
      lock: { mode: 'pessimistic_write' },
    });
    if (!appointment) {
      throw new NotFoundException(CHECK_IN_MESSAGES.APPOINTMENT_NOT_FOUND);
    }
    if (appointment.patientId !== dto.patientId) {
      throw new BadRequestException(CHECK_IN_MESSAGES.APPOINTMENT_OTHER_PATIENT);
    }
    if (appointment.branchId !== dto.branchId) {
      throw new BadRequestException(CHECK_IN_MESSAGES.APPOINTMENT_OTHER_BRANCH);
    }
    if (!APPOINTMENT_ACTIVE_STATUSES.includes(appointment.status)) {
      throw new ConflictException(CHECK_IN_MESSAGES.APPOINTMENT_NOT_ACTIVE);
    }
    const appointmentDate = (appointment.appointmentDate as unknown) instanceof Date
      ? (appointment.appointmentDate as unknown as Date).toISOString().slice(0, 10)
      : String(appointment.appointmentDate).slice(0, 10);
    if (appointmentDate !== today) {
      throw new BadRequestException(CHECK_IN_MESSAGES.APPOINTMENT_NOT_TODAY);
    }
    const existingVisit = await manager.findOne(PatientVisitOrmEntity, {
      where: { appointmentId: dto.appointmentId },
    });
    if (existingVisit) {
      throw new ConflictException(CHECK_IN_MESSAGES.APPOINTMENT_ALREADY_CHECKED_IN);
    }
    appointment.status = APPOINTMENT_STATUS.CHECKED_IN;
    await manager.save(appointment);
    return appointment;
  }

  private async nextQueueNumber(manager: EntityManager, branchId: string, date: string): Promise<number> {
    const row = await manager
      .createQueryBuilder(PatientVisitOrmEntity, 'visit')
      .select('COALESCE(MAX(visit.queueNumber), 0)', 'max')
      .where('visit.branchId = :branchId', { branchId })
      .andWhere('DATE(visit.createdAt) = :date', { date })
      .getRawOne<{ max: number | string }>();
    return Number(row?.max ?? 0) + 1;
  }

  private async nextQueueCode(
    manager: EntityManager,
    branchId: string,
    date: string,
    priorityLevel: string,
  ): Promise<string> {
    const prefix = queueCodePrefixFor(priorityLevel);
    const row = await manager
      .createQueryBuilder(PatientVisitOrmEntity, 'visit')
      .select(`COALESCE(MAX(CAST(substring(visit.queueCode from '([0-9]+)$') AS integer)), 0)`, 'max')
      .where('visit.branchId = :branchId', { branchId })
      .andWhere('DATE(visit.createdAt) = :date', { date })
      .andWhere('visit.priorityLevel = :priorityLevel', { priorityLevel })
      .getRawOne<{ max: number | string }>();
    return `${prefix}${(Number(row?.max ?? 0) + 1).toString().padStart(3, '0')}`;
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class UpdateVitalSignsUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
  ) {}

  async execute(id: string, dto: UpdateVitalSignsDto): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }
    if (VISIT_TERMINAL_STATUSES.includes(visit.status)) {
      throw new BadRequestException(`Lượt khám đã ở trạng thái ${visit.status}, không thể cập nhật sinh hiệu.`);
    }

    const updated = await this.repository.save({
      ...visit,
      ...dto,
    });

    return mapVisitToDto(updated);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class TransferRoomUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
    @InjectRepository(StaffAttendanceOrmEntity)
    private readonly attendanceRepository: Repository<StaffAttendanceOrmEntity>,
    @InjectRepository(StaffAssignmentOrmEntity)
    private readonly staffAssignmentRepository: Repository<StaffAssignmentOrmEntity>,
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
    @Optional()
    @InjectRepository(RoomOrmEntity)
    private readonly roomRepository?: Repository<RoomOrmEntity>,
  ) {}

  private async validateRoomAndDoctor(
    branchId: string,
    roomId?: string,
    doctorId?: string,
  ): Promise<void> {
    await validateRoomAndStaffOnDuty(
      this.attendanceRepository,
      this.staffAssignmentRepository,
      this.roomRepository,
      branchId,
      roomId,
      doctorId,
    );
  }

  async execute(id: string, dto: TransferRoomDto): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }

    // Trạng thái đích: theo yêu cầu, hoặc mặc định theo trạng thái hiện tại
    const targetStatus = dto.status || resolveDefaultTransferStatus(visit.status);
    if (!targetStatus) {
      throw new BadRequestException(`Bệnh nhân đang ở trạng thái ${visit.status}, không thể điều phối.`);
    }
    const order = await this.orderRepository.findByVisitId(id);
    const transferError = validateTransfer(visit.status, targetStatus, order?.items ?? []);
    if (transferError) {
      throw new BadRequestException(transferError);
    }

    // Validate Room and Doctor checked-in status
    if (dto.roomId || dto.doctorId) {
      await this.validateRoomAndDoctor(visit.branchId, dto.roomId, dto.doctorId);
    }

    const updated = await this.repository.save({
      ...visit,
      currentRoomId: dto.roomId,
      currentDoctorId: dto.doctorId || null,
      currentNurseId: dto.nurseId || null,
      status: targetStatus,
    });

    return this.mapToDto(updated);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class ConfirmResultsWaitUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
  ) {}

  async execute(id: string): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }

    if (visit.status !== PATIENT_VISIT_STATUS.ALL_SERVICES_DONE) {
      throw new BadRequestException('Lượt khám chưa ở trạng thái hoàn thành tất cả dịch vụ (ALL_SERVICES_DONE)');
    }

    const updated = await this.repository.save({
      ...visit,
      status: PATIENT_VISIT_STATUS.WAITING_RESULTS,
    });

    return this.mapToDto(updated);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class AcceptPatientUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
    @Optional()
    @InjectRepository(StaffAttendanceOrmEntity)
    private readonly attendanceRepository?: Repository<StaffAttendanceOrmEntity>,
  ) {}

  async execute(id: string, doctorId?: string): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }

    await this.validateStaffCanAccept(visit, doctorId);

    let newStatus = visit.status;
    if (visit.status === PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM) {
      newStatus = PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM;
    } else if (
      visit.status === PATIENT_VISIT_STATUS.WAITING_CONCLUSION ||
      visit.status === PATIENT_VISIT_STATUS.ALL_SERVICES_DONE
    ) {
      newStatus = PATIENT_VISIT_STATUS.IN_CONCLUSION;
    } else if (visit.status === PATIENT_VISIT_STATUS.WAITING_SERVICE) {
      newStatus = PATIENT_VISIT_STATUS.IN_SERVICE;
    } else {
      throw new BadRequestException(`Bệnh nhân đang ở trạng thái ${visit.status}, không thể tiếp nhận vào khám.`);
    }

    const updated = await this.repository.save({
      ...visit,
      status: newStatus,
      currentDoctorId: doctorId || visit.currentDoctorId,
    });

    return this.mapToDto(updated);
  }

  private async validateStaffCanAccept(visit: PatientVisit, doctorId?: string): Promise<void> {
    const acceptingStaffId = doctorId || visit.currentDoctorId;
    if (!acceptingStaffId) {
      throw new BadRequestException('Chưa có nhân sự phụ trách để tiếp nhận bệnh nhân');
    }

    if (visit.currentDoctorId && acceptingStaffId !== visit.currentDoctorId) {
      throw new BadRequestException('Nhân sự tiếp nhận không khớp với nhân sự đang được phân công cho lượt khám');
    }

    if (!visit.currentRoomId) {
      throw new BadRequestException('Lượt khám chưa được điều phối vào phòng');
    }

    if (!this.attendanceRepository) {
      throw new BadRequestException('Không thể xác thực trạng thái check-in của nhân sự');
    }

    const today = todayIsoDate();
    const attendance = await this.attendanceRepository.findOne({
      where: {
        staffId: acceptingStaffId,
        branchId: visit.branchId,
        date: today,
        status: STAFF_ATTENDANCE_STATUS.CHECKED_IN,
      },
      relations: { staff: true },
    });

    if (!attendance) {
      throw new BadRequestException('Nhân sự chỉ được tiếp nhận bệnh nhân sau khi đã check-in ca trực');
    }

    if (attendance.isAcceptingPatients === false) {
      throw new BadRequestException('Nhân sự hiện không nhận thêm bệnh nhân mới');
    }

    const title = attendance.staff?.title;
    if (
      (visit.status === PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM ||
        visit.status === PATIENT_VISIT_STATUS.WAITING_CONCLUSION ||
        visit.status === PATIENT_VISIT_STATUS.ALL_SERVICES_DONE) &&
      title &&
      title !== STAFF_TITLE.DOCTOR
    ) {
      throw new BadRequestException('Chỉ bác sĩ mới được tiếp nhận khám lâm sàng/kết luận');
    }
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}

@Injectable()
export class CompletePatientUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly repository: IPatientVisitRepository,
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
    @InjectRepository(RoomOrmEntity)
    private readonly roomRepository: Repository<RoomOrmEntity>,
    @InjectRepository(RoomServiceCapabilityOrmEntity)
    private readonly roomCapabilityRepository?: Repository<RoomServiceCapabilityOrmEntity>,
  ) {}

  /**
   * Bác sĩ hoàn thành khám => đóng các dịch vụ do chính phòng khám này thực hiện (vd phí khám):
   * COMPLETED + có kết quả, người thực hiện = bác sĩ hiện tại. Dịch vụ CLS của phòng khác giữ nguyên.
   */
  private async completeRoomServices(visit: PatientVisit, items: OrderItem[]): Promise<OrderItem[]> {
    if (!visit.currentRoomId || !this.roomCapabilityRepository || items.length === 0) return items;
    const capabilities = await this.roomCapabilityRepository.find({ where: { roomId: visit.currentRoomId } });
    const roomServiceIds = new Set(capabilities.map((capability) => capability.serviceId));
    if (roomServiceIds.size === 0) return items;

    const updated: OrderItem[] = [];
    for (const item of items) {
      if (!roomServiceIds.has(item.serviceId) || isItemFinished(item)) {
        updated.push(item);
        continue;
      }
      updated.push(
        await this.orderRepository.saveItem({
          ...item,
          status: ORDER_ITEM_STATUS.COMPLETED,
          resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED,
          performedById: visit.currentDoctorId ?? item.performedById ?? null,
        }),
      );
    }
    return updated;
  }

  async execute(id: string): Promise<PatientVisitResponseDto> {
    const visit = await this.repository.findById(id);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }

    let newStatus = visit.status;
    let nextRoomId = visit.currentRoomId;
    let nextDoctorId = visit.currentDoctorId;

    const order = await this.orderRepository.findByVisitId(id);
    let items = order?.items ?? [];

    if (visit.status === PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM) {
      items = await this.completeRoomServices(visit, items);
      // Còn dịch vụ chưa xong/chưa có kết quả hoặc chưa thu tiền => chuyển điều phối
      if (hasUnfinishedItems(items) || hasUnpaidActiveItems(items)) {
        newStatus = PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE;
        // Transfer to coordination/reception room
        const coordRoom = await this.roomRepository.findOne({
          where: [
            { branchId: visit.branchId, code: COORDINATION_ROOM.CODE },
            ...COORDINATION_ROOM.NAME_KEYWORDS.map((keyword) => ({
              branchId: visit.branchId,
              type: ROOM_TYPE.CLINIC,
              name: Like(`%${keyword}%`),
            })),
          ],
        });
        if (coordRoom) {
          nextRoomId = coordRoom.id;
          nextDoctorId = null;
        }
      } else {
        newStatus = PATIENT_VISIT_STATUS.COMPLETED;
      }
    } else if (visit.status === PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE) {
      // Khám xong trước khi thu tiền: đóng khi mọi dịch vụ đã có kết quả và đã thu
      if (!canCloseAfterExam(visit.status, items)) {
        throw new BadRequestException(
          'Còn dịch vụ chưa thực hiện xong, chưa có kết quả hoặc chưa thanh toán, chưa thể kết thúc lượt khám.',
        );
      }
      newStatus = PATIENT_VISIT_STATUS.COMPLETED;
    } else if (visit.status === PATIENT_VISIT_STATUS.IN_CONCLUSION) {
      // Kiểm tra tiền trước: không tự đóng dịch vụ khám khi chưa thu tiền
      if (hasUnpaidActiveItems(items)) {
        throw new BadRequestException('Còn dịch vụ chưa thanh toán, chưa thể kết thúc lượt khám.');
      }
      // Bệnh nhân có thể quay lại kết luận khi dịch vụ khám lâm sàng còn mở (bác sĩ chưa bấm hoàn thành khám
      // trước khi gửi đi CLS) → bác sĩ kết luận tại phòng khám thì đóng luôn dịch vụ khám của phòng này
      items = await this.completeRoomServices(visit, items);
      if (hasUnfinishedItems(items)) {
        throw new BadRequestException('Còn dịch vụ chưa thực hiện xong hoặc chưa có kết quả, chưa thể kết thúc lượt khám.');
      }
      newStatus = PATIENT_VISIT_STATUS.COMPLETED;
    } else {
      throw new BadRequestException(`Bệnh nhân đang ở trạng thái ${visit.status}, không thể kết thúc.`);
    }

    const updated = await this.repository.save({
      ...visit,
      status: newStatus,
      currentRoomId: nextRoomId,
      currentDoctorId: nextDoctorId,
    });

    return this.mapToDto(updated);
  }

  private mapToDto(model: PatientVisit): PatientVisitResponseDto {
    return {
      id: model.id,
      visitCode: model.visitCode,
      patientId: model.patientId,
      patient: model.patient,
      branchId: model.branchId,
      branch: model.branch,
      appointmentId: model.appointmentId,
      currentRoomId: model.currentRoomId,
      currentRoom: model.currentRoom,
      currentDoctorId: model.currentDoctorId,
      currentDoctor: model.currentDoctor,
      currentNurseId: model.currentNurseId,
      currentNurse: model.currentNurse,
      queueNumber: model.queueNumber,
      priorityLevel: model.priorityLevel,
      queueCode: model.queueCode,
      status: model.status,
      reason: model.reason,
      pulse: model.pulse,
      bloodPressure: model.bloodPressure,
      temperature: model.temperature,
      weight: model.weight,
      height: model.height,
      createdAt: model.createdAt!,
      updatedAt: model.updatedAt!,
    };
  }
}



/**
 * Dịch vụ & kết quả của một lượt khám (chỉ đọc, không tạo đơn).
 * Controller kiểm tra bệnh nhân chỉ xem được lượt khám của mình.
 */
@Injectable()
export class GetVisitServicesUseCase {
  constructor(
    @Inject(IPatientVisitRepositoryToken)
    private readonly visitRepository: IPatientVisitRepository,
    @Inject(IOrderRepositoryToken)
    private readonly orderRepository: IOrderRepository,
  ) {}

  async getVisitPatientId(visitId: string): Promise<string> {
    const visit = await this.visitRepository.findById(visitId);
    if (!visit) {
      throw new NotFoundException('Không tìm thấy lượt khám bệnh nhân');
    }
    return visit.patientId;
  }

  async execute(visitId: string): Promise<VisitServicesResponseDto> {
    const order = await this.orderRepository.findByVisitId(visitId);
    const items = (order?.items ?? []).map((item) => {
      const resultReady = item.resultStatus === ORDER_ITEM_RESULT_STATUS.COMPLETED;
      return {
        id: item.id,
        serviceId: item.serviceId,
        serviceCode: item.service?.code ?? null,
        serviceName: item.service?.name ?? null,
        category: item.service?.category ?? null,
        quantity: Number(item.quantity),
        price: Number(item.price),
        status: item.status,
        isPaid: item.isPaid ?? false,
        resultStatus: item.resultStatus ?? ORDER_ITEM_RESULT_STATUS.NONE,
        resultNotes: resultReady ? (item.resultNotes ?? null) : null,
        performedByName: item.performedBy?.fullName ?? null,
      };
    });
    return {
      visitId,
      orderCode: order?.orderCode ?? null,
      orderStatus: order?.status ?? null,
      totalAmount: Number(order?.totalAmount ?? 0),
      items,
    };
  }
}
