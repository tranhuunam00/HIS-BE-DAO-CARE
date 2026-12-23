import { Injectable } from '@nestjs/common';
import { DataSource, In } from 'typeorm';
import { AppointmentOrmEntity } from '../../../reception/infrastructure/database/appointment.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { MedicalRecordOrmEntity } from '../database/medical-record.entity';
import {
  APPOINTMENT_ACTIVE_STATUSES,
  APPOINTMENT_STATUS,
  CODE_PREFIX,
  VISIT_MODE,
} from '../../../../common/constants/workflow.constants';
import {
  nextSequenceCode,
  nowClinicTime,
  retryOnUniqueViolation,
  todayIsoDate,
  toShortDate,
} from '../../../../common/database/sequence.helpers';
import {
  FOLLOW_UP_SEARCH_DAYS,
  addDaysIso,
  followUpAppointmentNote,
  isWorkingDay,
  pickFollowUpSlot,
} from '../../domain/policies/follow-up.policy';
import type { FollowUpAppointmentRef, IFollowUpScheduler } from '../../domain/repositories/clinical.repository.interface';

/**
 * Tạo lịch hẹn tái khám cùng chi nhánh, cùng bác sĩ của lượt khám.
 * Không tạo nếu bệnh nhân đã có lịch hẹn còn hiệu lực trong khoảng tìm ngày, hoặc bệnh án đã có lịch tái khám.
 * Lịch mới được thông báo cho bệnh nhân qua PatientEventsSubscriber (chèn appointments).
 */
@Injectable()
export class FollowUpSchedulerService implements IFollowUpScheduler {
  constructor(private readonly dataSource: DataSource) {}

  async scheduleFollowUp(input: {
    visitId: string;
    patientId: string;
    doctorId: string | null;
    followUpDate: string;
    followUpNote: string | null;
    recordId: string;
  }): Promise<FollowUpAppointmentRef | null> {
    const records = this.dataSource.getRepository(MedicalRecordOrmEntity);
    const appointments = this.dataSource.getRepository(AppointmentOrmEntity);
    const record = await records.findOne({ where: { id: input.recordId }, select: { id: true, followUpAppointmentId: true } });
    if (!record || record.followUpAppointmentId) return null;

    const visit = await this.dataSource.getRepository(PatientVisitOrmEntity).findOne({
      where: { id: input.visitId },
      select: { id: true, branchId: true, visitCode: true, currentDoctorId: true },
    });
    if (!visit) return null;
    const branch = await this.dataSource.getRepository(BranchOrmEntity).findOne({
      where: { id: visit.branchId },
      select: { id: true, openTime: true, closeTime: true, workingDays: true },
    });
    if (!branch) return null;
    const doctorId = input.doctorId ?? visit.currentDoctorId ?? null;
    const lastDay = addDaysIso(input.followUpDate, FOLLOW_UP_SEARCH_DAYS - 1);

    // Bệnh nhân đã tự đặt lịch quanh ngày hẹn -> không tạo trùng
    const existing = await appointments
      .createQueryBuilder('a')
      .where('a.patientId = :patientId', { patientId: input.patientId })
      .andWhere('a.status IN (:...statuses)', { statuses: [...APPOINTMENT_ACTIVE_STATUSES] })
      .andWhere('a.appointmentDate BETWEEN :from AND :to', { from: input.followUpDate, to: lastDay })
      .getCount();
    if (existing > 0) return null;

    const today = todayIsoDate();
    for (let i = 0; i < FOLLOW_UP_SEARCH_DAYS; i++) {
      const day = addDaysIso(input.followUpDate, i);
      if (!isWorkingDay(day, branch.workingDays)) continue;
      const busy = doctorId
        ? await appointments.find({
            where: { doctorId, appointmentDate: day, status: In([...APPOINTMENT_ACTIVE_STATUSES, APPOINTMENT_STATUS.CHECKED_IN]) },
            select: { startTime: true, endTime: true },
          })
        : [];
      const slot = pickFollowUpSlot(branch.openTime, branch.closeTime, busy, day === today ? nowClinicTime() : null);
      if (!slot) continue;

      const prefix = `${CODE_PREFIX.APPOINTMENT}${toShortDate(day)}-`;
      const saved = await retryOnUniqueViolation(() =>
        this.dataSource.transaction(async (manager) => {
          const code = await nextSequenceCode(manager, AppointmentOrmEntity, 'appointmentCode', prefix);
          const appt = await manager.getRepository(AppointmentOrmEntity).save(
            manager.getRepository(AppointmentOrmEntity).create({
              appointmentCode: code,
              patientId: input.patientId,
              branchId: branch.id,
              doctorId,
              appointmentDate: day,
              startTime: slot.startTime,
              endTime: slot.endTime,
              status: APPOINTMENT_STATUS.BOOKED,
              notes: followUpAppointmentNote(visit.visitCode ?? null, input.followUpNote),
              visitMode: VISIT_MODE.CLINIC,
              isGuest: false,
              symptomImages: [],
            }),
          );
          await manager.getRepository(MedicalRecordOrmEntity).update({ id: input.recordId }, { followUpAppointmentId: appt.id });
          return appt;
        }),
      );
      return { id: saved.id, appointmentCode: saved.appointmentCode, appointmentDate: day, startTime: slot.startTime };
    }
    return null;
  }
}
