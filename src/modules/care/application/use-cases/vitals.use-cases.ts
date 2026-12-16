import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ALERT_KIND,
  ALERT_STATUS,
  CARE_MESSAGES,
  CONSECUTIVE_ABNORMAL_FOR_RED,
  RED_ALERT_SLA_MINUTES,
  RISK_TIER,
  VITAL_SOURCE,
  VITAL_TYPE,
  VITAL_UNIT,
  type AlertStatus,
  type VitalSource,
  type VitalType,
} from '../../domain/constants/care.constants';
import type { CareAlert, HomeVital } from '../../domain/entities/care.models';
import {
  formatReading,
  isAbnormal,
  shouldRaiseRedAlert,
  thresholdsOf,
  staffDisplayName,
} from '../../domain/policies/care.policies';
import {
  ICareAccessToken,
  ICareClockToken,
  ICareRepositoryToken,
  type ICareAccess,
  type ICareClock,
  type ICareRepository,
} from '../../domain/repositories/care.repository.interface';
import { assertStaff, type CareUser } from './care.context';

const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 86_400_000;
const DEFAULT_VITAL_DAYS = 30;

export interface RecordVitalInput {
  type: VitalType;
  systolic?: number | null;
  diastolic?: number | null;
  value?: number | null;
  measuredAt?: string | null;
  source?: VitalSource;
  note?: string | null;
}

export interface RecordVitalResult {
  vital: HomeVital;
  /** Cảnh báo đỏ vừa phát (lần vượt ngưỡng liên tiếp thứ 2) */
  alert: CareAlert | null;
  consecutiveAbnormal: number;
}

@Injectable()
export class RecordVitalUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    patientId: string,
    input: RecordVitalInput,
  ): Promise<RecordVitalResult> {
    await this.access.assertCanAccessPatient(user, patientId);
    const isBp = input.type === VITAL_TYPE.BLOOD_PRESSURE;
    if (
      isBp
        ? !(input.systolic && input.diastolic)
        : !(input.value && input.value > 0)
    ) {
      throw new BadRequestException(CARE_MESSAGES.VITAL_VALUE_REQUIRED);
    }
    const patient = await this.repo.getPatient(patientId);
    if (!patient) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    const member = await this.repo.findMemberByPatient(patientId);
    const reading = {
      type: input.type,
      systolic: input.systolic ?? null,
      diastolic: input.diastolic ?? null,
      value: input.value ?? null,
    };
    const abnormal = isAbnormal(reading, thresholdsOf(member));

    const vital = await this.repo.createVital({
      patientId,
      type: input.type,
      systolic: isBp ? input.systolic! : null,
      diastolic: isBp ? input.diastolic! : null,
      value: isBp ? null : input.value!,
      unit: VITAL_UNIT[input.type],
      source: input.source ?? VITAL_SOURCE.APP,
      isAbnormal: abnormal,
      measuredAt: input.measuredAt
        ? new Date(input.measuredAt)
        : this.clock.now(),
      note: input.note ?? null,
    });

    if (!abnormal) return { vital, alert: null, consecutiveAbnormal: 0 };

    const recent = await this.repo.listVitals(patientId, {
      type: input.type,
      limit: CONSECUTIVE_ABNORMAL_FOR_RED + 3,
    });
    let streak = 0;
    for (const v of recent) {
      if (!v.isAbnormal) break;
      streak += 1;
    }
    if (!shouldRaiseRedAlert(recent))
      return { vital, alert: null, consecutiveAbnormal: streak };

    const open = await this.repo.listAlerts({
      patientIds: [patientId],
      statuses: [ALERT_STATUS.OPEN, ALERT_STATUS.CALLED],
      kind: ALERT_KIND.VITAL_THRESHOLD,
    });
    if (open.some((a) => a.level === RISK_TIER.RED))
      return { vital, alert: null, consecutiveAbnormal: streak };

    const now = this.clock.now();
    const time = `${String(vital.measuredAt.getHours()).padStart(2, '0')}:${String(vital.measuredAt.getMinutes()).padStart(2, '0')}`;
    const alert = await this.repo.createAlert({
      patientId,
      householdId: member?.householdId ?? null,
      level: RISK_TIER.RED,
      kind: ALERT_KIND.VITAL_THRESHOLD,
      message: `${formatReading(reading)} · vượt ngưỡng lần ${streak} liên tiếp · ${time}`,
      status: ALERT_STATUS.OPEN,
      slaDueAt: new Date(now.getTime() + RED_ALERT_SLA_MINUTES * MS_PER_MINUTE),
      handledAt: null,
      handledByName: null,
      note: null,
    });
    return { vital, alert, consecutiveAbnormal: streak };
  }
}

@Injectable()
export class ListVitalsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    patientId: string,
    filter: { type?: VitalType; days?: number },
  ): Promise<HomeVital[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    const days =
      filter.days && filter.days > 0 ? filter.days : DEFAULT_VITAL_DAYS;
    const from = new Date(this.clock.now().getTime() - days * MS_PER_DAY);
    return this.repo.listVitals(patientId, { type: filter.type, from });
  }
}

export interface UpdateAlertInput {
  status: AlertStatus;
  note?: string | null;
}

/** Điều dưỡng/BSGĐ cập nhật cảnh báo: đã gọi, đã xử lý. */
@Injectable()
export class UpdateAlertUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    id: string,
    input: UpdateAlertInput,
  ): Promise<CareAlert> {
    assertStaff(this.access, user);
    const alert = await this.repo.getAlert(id);
    if (!alert) throw new NotFoundException(CARE_MESSAGES.ALERT_NOT_FOUND);
    const staff = await this.repo.getStaffByUserId(user.sub);
    await this.repo.updateAlert(id, {
      status: input.status,
      note: input.note ?? alert.note,
      handledAt: this.clock.now(),
      handledByName: staff
        ? staffDisplayName(staff.fullName, staff.title)
        : alert.handledByName,
    });
    return (await this.repo.getAlert(id))!;
  }
}

/** Cảnh báo của người bệnh (app: "Vượt ngưỡng 2 lần liên tiếp"). */
@Injectable()
export class ListPatientAlertsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(user: CareUser, patientId: string): Promise<CareAlert[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.repo.listAlerts({ patientIds: [patientId] });
  }
}
