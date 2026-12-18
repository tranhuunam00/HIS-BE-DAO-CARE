import { Injectable, Logger } from '@nestjs/common';
import {
  DataSource,
  EntitySubscriberInterface,
  InsertEvent,
  UpdateEvent,
} from 'typeorm';
import { OrderItemOrmEntity } from '../../../billing/infrastructure/database/order-item.entity';
import { OrderOrmEntity } from '../../../billing/infrastructure/database/order.entity';
import { AppointmentOrmEntity } from '../../../reception/infrastructure/database/appointment.entity';
import { ServiceOrmEntity } from '../../../medical/infrastructure/database/service.entity';
import { BranchOrmEntity } from '../../../org/infrastructure/database/branch.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import {
  APPOINTMENT_STATUS,
  ORDER_ITEM_RESULT_STATUS,
} from '../../../../common/constants/workflow.constants';
import { RealtimeGateway } from '../../presentation/ws/realtime.gateway';

const ddmm = (date: string | Date | null | undefined): string => {
  if (!date) return '';
  if (date instanceof Date) {
    const p2 = (n: number) => String(n).padStart(2, '0');
    return `${p2(date.getDate())}/${p2(date.getMonth() + 1)}/${date.getFullYear()}`;
  }
  const s = String(date).slice(0, 10);
  const [y, m, d] = s.split('-');
  return d && m && y ? `${d}/${m}/${y}` : s;
};
const hhmm = (t: string | null | undefined) => (t ? String(t).slice(0, 5) : '');

/**
 * Lắng nghe thay đổi dữ liệu quan trọng để báo người bệnh (chuông trong app + push):
 * - Có kết quả dịch vụ (order_items.result_status → COMPLETED)
 * - Đặt lịch / đổi giờ / hủy lịch khám (appointments)
 * Đặt ở tầng dữ liệu nên mọi luồng (lễ tân, bác sĩ, KTV, app) đều được báo mà không phải sửa từng use case.
 */
@Injectable()
export class PatientEventsSubscriber implements EntitySubscriberInterface {
  private readonly logger = new Logger(PatientEventsSubscriber.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly gateway: RealtimeGateway,
  ) {
    dataSource.subscribers.push(this);
  }

  /** Chạy sau khi lưu xong, không chặn và không làm hỏng giao dịch nghiệp vụ */
  private later(task: () => Promise<void>) {
    setTimeout(() => {
      task().catch((err) => this.logger.warn(`Không gửi được thông báo: ${err?.message || err}`));
    }, 300);
  }

  afterUpdate(event: UpdateEvent<unknown>): void {
    const target = event.metadata?.target;
    if (target === OrderItemOrmEntity) {
      const item = event.entity as Partial<OrderItemOrmEntity> | undefined;
      const before = event.databaseEntity as OrderItemOrmEntity | undefined;
      if (
        item?.resultStatus === ORDER_ITEM_RESULT_STATUS.COMPLETED &&
        before?.resultStatus !== ORDER_ITEM_RESULT_STATUS.COMPLETED
      ) {
        const orderId = item.orderId ?? before?.orderId;
        const serviceId = item.serviceId ?? before?.serviceId;
        this.later(() => this.notifyResult(orderId, serviceId));
      }
      return;
    }
    if (target === AppointmentOrmEntity) {
      const appt = event.entity as Partial<AppointmentOrmEntity> | undefined;
      const before = event.databaseEntity as AppointmentOrmEntity | undefined;
      if (!appt || !before) return;
      if (appt.status === APPOINTMENT_STATUS.CANCELLED && before.status !== APPOINTMENT_STATUS.CANCELLED) {
        // Người bệnh tự hủy thì không cần báo lại chính họ
        if (appt.cancelledByPatient) return;
        this.later(() => this.notifyAppointment({ ...before, ...appt } as AppointmentOrmEntity, 'APPOINTMENT_CANCELLED'));
        return;
      }
      const dateChanged =
        appt.appointmentDate !== undefined && ddmm(appt.appointmentDate) !== ddmm(before.appointmentDate);
      const timeChanged = appt.startTime !== undefined && hhmm(appt.startTime) !== hhmm(before.startTime);
      const confirmed =
        appt.status === APPOINTMENT_STATUS.CONFIRMED && before.status !== APPOINTMENT_STATUS.CONFIRMED;
      if (dateChanged || timeChanged) {
        this.later(() => this.notifyAppointment({ ...before, ...appt } as AppointmentOrmEntity, 'APPOINTMENT_CHANGED'));
      } else if (confirmed) {
        this.later(() => this.notifyAppointment({ ...before, ...appt } as AppointmentOrmEntity, 'APPOINTMENT_CONFIRMED'));
      }
    }
  }

  afterInsert(event: InsertEvent<unknown>): void {
    if (event.metadata?.target !== AppointmentOrmEntity) return;
    const appt = event.entity as AppointmentOrmEntity | undefined;
    if (!appt?.patientId) return;
    this.later(() => this.notifyAppointment(appt, 'APPOINTMENT_BOOKED'));
  }

  private async notifyResult(orderId?: string, serviceId?: string): Promise<void> {
    if (!orderId) return;
    const order = await this.dataSource
      .getRepository(OrderOrmEntity)
      .findOne({ where: { id: orderId }, select: { id: true, patientId: true, visitId: true } });
    if (!order?.patientId) return;
    const service = serviceId
      ? await this.dataSource
          .getRepository(ServiceOrmEntity)
          .findOne({ where: { id: serviceId }, select: { id: true, name: true } })
      : null;
    await this.gateway.notifyPatient(order.patientId, {
      type: 'RESULT_READY',
      title: 'Đã có kết quả',
      body: `${service?.name || 'Dịch vụ'} đã có kết quả. Bấm để xem.`,
      visitId: order.visitId,
      orderId: order.id,
    });
  }

  private async notifyAppointment(
    appt: AppointmentOrmEntity,
    type: 'APPOINTMENT_BOOKED' | 'APPOINTMENT_CHANGED' | 'APPOINTMENT_CANCELLED' | 'APPOINTMENT_CONFIRMED',
  ): Promise<void> {
    if (!appt.patientId) return;
    const [branch, doctor] = await Promise.all([
      appt.branchId
        ? this.dataSource
            .getRepository(BranchOrmEntity)
            .findOne({ where: { id: appt.branchId }, select: { id: true, name: true } })
        : null,
      appt.doctorId
        ? this.dataSource
            .getRepository(StaffOrmEntity)
            .findOne({ where: { id: appt.doctorId }, select: { id: true, fullName: true } })
        : null,
    ]);
    const when = `${hhmm(appt.startTime)} ngày ${ddmm(appt.appointmentDate)}`;
    const where = [doctor?.fullName, branch?.name].filter(Boolean).join(' · ');
    const titles = {
      APPOINTMENT_BOOKED: 'Đã đặt lịch khám',
      APPOINTMENT_CONFIRMED: 'Lịch khám đã được xác nhận',
      APPOINTMENT_CHANGED: 'Lịch khám đã đổi giờ',
      APPOINTMENT_CANCELLED: 'Lịch khám đã bị hủy',
    };
    const body =
      type === 'APPOINTMENT_CANCELLED'
        ? `Lịch ${when} đã hủy${appt.cancelReason ? `: ${appt.cancelReason}` : ''}. Liên hệ phòng khám để đặt lại.`
        : `${when}${where ? ` · ${where}` : ''}`;
    await this.gateway.notifyPatient(appt.patientId, {
      type,
      title: titles[type],
      body,
      appointmentId: appt.id,
    });
  }
}
