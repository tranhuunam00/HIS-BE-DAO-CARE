import { Injectable } from '@nestjs/common';
import { RealtimeGateway } from '../../../realtime/presentation/ws/realtime.gateway';
import { HOME_VISIT_NOTIFICATION_TYPE } from '../../domain/home-visit.constants';
import type { IHomeVisitNotifier } from '../../domain/repositories/home-visit.repository.interface';

/** Thông báo người bệnh qua socket + push (dùng chung kênh realtime) */
@Injectable()
export class HomeVisitNotifier implements IHomeVisitNotifier {
  constructor(private readonly gateway: RealtimeGateway) {}

  notify(patientId: string, notice: { title: string; body: string; homeVisitId: string; status: string }): Promise<void> {
    return this.gateway.notifyPatient(patientId, { type: HOME_VISIT_NOTIFICATION_TYPE, ...notice });
  }
}
