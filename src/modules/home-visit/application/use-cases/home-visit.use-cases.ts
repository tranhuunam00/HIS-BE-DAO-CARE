import { BadRequestException, ForbiddenException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { todayIsoDate } from '../../../../common/database/sequence.helpers';
import {
  CARE_PLAN_STATUS,
  EMERGENCY_PHONE,
  EMERGENCY_RED_FLAGS,
  HOME_SERVICE,
  HOME_VISIT_MESSAGES,
  HOME_VISIT_STATUS,
  type HomeServiceType,
  type HomeVisitStatus,
} from '../../domain/home-visit.constants';
import {
  buildChecklist,
  canTransition,
  carePlanDates,
  checklistComplete,
  screenRedFlags,
  statusNotice,
} from '../../domain/policies/home-visit.policy';
import {
  IHomeVisitNotifierToken,
  IHomeVisitRepositoryToken,
  type HomeCarePlan,
  type HomeVisit,
  type HomeVisitFilter,
  type IHomeVisitNotifier,
  type IHomeVisitRepository,
  type NewHomeVisit,
} from '../../domain/repositories/home-visit.repository.interface';
import type {
  AssignHomeVisitDto,
  CarePlanResponseDto,
  CreateCarePlanDto,
  CreateHomeVisitDto,
  CreateHomeVisitResultDto,
  HomeVisitOptionsDto,
  HomeVisitResponseDto,
} from '../dtos/home-visit.dto';

/** Người thao tác: userId + phạm vi chi nhánh (undefined = mọi chi nhánh; người bệnh không có) */
export interface HomeVisitActor {
  userId: string;
  branchIds?: string[];
}

const label = (type: string) => HOME_SERVICE[type as HomeServiceType]?.label ?? type;
const OPEN_FOR_CHECKLIST: string[] = [HOME_VISIT_STATUS.SCHEDULED, HOME_VISIT_STATUS.ON_THE_WAY, HOME_VISIT_STATUS.ARRIVED];

export const toHomeVisitDto = (v: HomeVisit & Partial<HomeVisitResponseDto>): HomeVisitResponseDto => ({
  ...v,
  serviceLabel: label(v.serviceType),
});

const toPlanDto = (p: HomeCarePlan): CarePlanResponseDto => ({ ...p });

function assertBranch(actor: HomeVisitActor, branchId: string) {
  if (actor.branchIds && !actor.branchIds.includes(branchId)) throw new NotFoundException(HOME_VISIT_MESSAGES.NOT_FOUND);
}

@Injectable()
export class HomeVisitService {
  private readonly logger = new Logger(HomeVisitService.name);

  constructor(
    @Inject(IHomeVisitRepositoryToken) private readonly repo: IHomeVisitRepository,
    @Inject(IHomeVisitNotifierToken) private readonly notifier: IHomeVisitNotifier,
  ) {}

  getOptions(): HomeVisitOptionsDto {
    return {
      services: Object.entries(HOME_SERVICE).map(([code, s]) => ({ code, label: s.label, sop: s.sop })),
      redFlags: EMERGENCY_RED_FLAGS.map((f) => ({ ...f })),
      emergencyPhone: EMERGENCY_PHONE,
    };
  }

  /** Tiếp nhận yêu cầu (người bệnh tự gửi hoặc điều phối nhập hộ). Có dấu hiệu cấp cứu → lưu EMERGENCY_115, không xếp lịch. */
  async request(actor: HomeVisitActor, dto: CreateHomeVisitDto, today = todayIsoDate()): Promise<CreateHomeVisitResultDto> {
    assertBranch(actor, dto.branchId);
    const screening = screenRedFlags(dto.redFlags);
    if (!screening) throw new BadRequestException(HOME_VISIT_MESSAGES.INVALID_FLAG);
    if (dto.preferredDate && dto.preferredDate < today) throw new BadRequestException(HOME_VISIT_MESSAGES.PAST_DATE);
    const sop = HOME_SERVICE[dto.serviceType as HomeServiceType].sop;
    const saved = await this.repo.create(
      this.newVisit({
        patientId: dto.patientId,
        branchId: dto.branchId,
        serviceType: dto.serviceType,
        status: screening.emergency ? HOME_VISIT_STATUS.EMERGENCY_115 : HOME_VISIT_STATUS.NEW,
        address: dto.address.trim(),
        contactPhone: dto.contactPhone?.trim() || null,
        preferredDate: dto.preferredDate ?? null,
        preferredTime: dto.preferredTime ?? null,
        symptoms: dto.symptoms?.trim() || null,
        redFlags: screening.flags,
        sopCode: sop,
        checklist: screening.emergency ? [] : buildChecklist(await this.repo.sopStepTitles(sop)),
        createdBy: actor.userId,
      }),
    );
    return {
      emergency: screening.emergency,
      message: screening.emergency ? HOME_VISIT_MESSAGES.EMERGENCY : null,
      emergencyPhone: EMERGENCY_PHONE,
      request: toHomeVisitDto(saved),
    };
  }

  async list(filter: HomeVisitFilter): Promise<HomeVisitResponseDto[]> {
    return (await this.repo.list(filter)).map(toHomeVisitDto);
  }

  async get(actor: HomeVisitActor, id: string): Promise<HomeVisitResponseDto> {
    const v = await this.load(actor, id);
    const [view] = await this.repo.list({ ids: [id] });
    return toHomeVisitDto(view ?? v);
  }

  /** Điều phối phân công đội + giờ đến (NEW → SCHEDULED, hoặc đổi lịch khi đã SCHEDULED) */
  async assign(actor: HomeVisitActor, id: string, dto: AssignHomeVisitDto, today = todayIsoDate()): Promise<HomeVisitResponseDto> {
    const v = await this.load(actor, id);
    if (!canTransition(v.status as HomeVisitStatus, HOME_VISIT_STATUS.SCHEDULED)) throw new BadRequestException(HOME_VISIT_MESSAGES.INVALID_TRANSITION);
    if (dto.scheduledDate < today) throw new BadRequestException(HOME_VISIT_MESSAGES.PAST_DATE);
    const team = await this.validTeam(v.branchId, dto.leadStaffId, dto.teamStaffIds);
    const patch = { status: HOME_VISIT_STATUS.SCHEDULED, scheduledDate: dto.scheduledDate, scheduledTime: dto.scheduledTime, ...team };
    await this.repo.update(id, patch);
    await this.notify({ ...v, ...patch }, `${dto.scheduledTime} ngày ${dto.scheduledDate.split('-').reverse().join('/')}`);
    return this.get(actor, id);
  }

  async changeStatus(actor: HomeVisitActor, id: string, status: HomeVisitStatus, note?: string, now = new Date()): Promise<HomeVisitResponseDto> {
    const v = await this.load(actor, id);
    if (status === HOME_VISIT_STATUS.SCHEDULED || !canTransition(v.status as HomeVisitStatus, status)) {
      throw new BadRequestException(HOME_VISIT_MESSAGES.INVALID_TRANSITION);
    }
    const text = note?.trim() || null;
    const patch: Partial<HomeVisit> = { status };
    if (status === HOME_VISIT_STATUS.ON_THE_WAY) patch.departedAt = now;
    if (status === HOME_VISIT_STATUS.ARRIVED) patch.arrivedAt = now;
    if (status === HOME_VISIT_STATUS.COMPLETED) {
      if (!checklistComplete(v.checklist)) throw new BadRequestException(HOME_VISIT_MESSAGES.CHECKLIST_INCOMPLETE);
      patch.completedAt = now;
      patch.resultNote = text;
    }
    if (status === HOME_VISIT_STATUS.CANCELLED) {
      if (!text) throw new BadRequestException(HOME_VISIT_MESSAGES.CANCEL_REASON_REQUIRED);
      patch.cancelReason = text;
    }
    await this.repo.update(id, patch);
    await this.notify({ ...v, ...patch });
    if (v.carePlanId && (status === HOME_VISIT_STATUS.COMPLETED || status === HOME_VISIT_STATUS.CANCELLED)) {
      await this.closePlanIfDone(v.carePlanId);
    }
    return this.get(actor, id);
  }

  /** Người bệnh tự hủy khi đội chưa lên đường */
  async cancelByPatient(patientIds: string[], userId: string, id: string, reason: string): Promise<HomeVisitResponseDto> {
    const v = await this.repo.findById(id);
    if (!v || !patientIds.includes(v.patientId)) throw new NotFoundException(HOME_VISIT_MESSAGES.NOT_FOUND);
    if (v.status !== HOME_VISIT_STATUS.NEW && v.status !== HOME_VISIT_STATUS.SCHEDULED) {
      throw new BadRequestException(HOME_VISIT_MESSAGES.INVALID_TRANSITION);
    }
    return this.changeStatus({ userId }, id, HOME_VISIT_STATUS.CANCELLED, reason);
  }

  async toggleChecklist(actor: HomeVisitActor, id: string, index: number, done: boolean, now = new Date()): Promise<HomeVisitResponseDto> {
    const v = await this.load(actor, id);
    if (!OPEN_FOR_CHECKLIST.includes(v.status)) throw new BadRequestException(HOME_VISIT_MESSAGES.INVALID_TRANSITION);
    if (!Number.isInteger(index) || index < 0 || index >= v.checklist.length) throw new BadRequestException(HOME_VISIT_MESSAGES.CHECKLIST_INDEX);
    const checklist = v.checklist.map((item, i) =>
      i === index ? { ...item, done, doneAt: done ? now.toISOString() : null, doneBy: done ? actor.userId : null } : item,
    );
    await this.repo.update(id, { checklist });
    return this.get(actor, id);
  }

  /** Kế hoạch chăm sóc nhiều buổi: tạo luôn từng buổi (đã phân công nếu có người phụ trách) */
  async createPlan(actor: HomeVisitActor, dto: CreateCarePlanDto, today = todayIsoDate()): Promise<CarePlanResponseDto> {
    assertBranch(actor, dto.branchId);
    if (dto.startDate < today) throw new BadRequestException(HOME_VISIT_MESSAGES.PAST_DATE);
    const team = dto.leadStaffId ? await this.validTeam(dto.branchId, dto.leadStaffId, dto.teamStaffIds) : { leadStaffId: null, teamStaffIds: [] };
    const sop = HOME_SERVICE[dto.serviceType as HomeServiceType].sop;
    const checklist = buildChecklist(await this.repo.sopStepTitles(sop));
    const visits = carePlanDates(dto.startDate, dto.totalSessions, dto.intervalDays).map((date, i) =>
      this.newVisit({
        patientId: dto.patientId,
        branchId: dto.branchId,
        serviceType: dto.serviceType,
        status: team.leadStaffId ? HOME_VISIT_STATUS.SCHEDULED : HOME_VISIT_STATUS.NEW,
        address: dto.address.trim(),
        contactPhone: dto.contactPhone?.trim() || null,
        preferredDate: date,
        preferredTime: dto.startTime,
        scheduledDate: team.leadStaffId ? date : null,
        scheduledTime: team.leadStaffId ? dto.startTime : null,
        sopCode: sop,
        checklist,
        sessionNo: i + 1,
        createdBy: actor.userId,
        ...team,
      }),
    );
    const plan = await this.repo.createPlanWithVisits(
      {
        patientId: dto.patientId,
        branchId: dto.branchId,
        serviceType: dto.serviceType,
        title: dto.title.trim(),
        totalSessions: dto.totalSessions,
        intervalDays: dto.intervalDays,
        startDate: dto.startDate,
        status: CARE_PLAN_STATUS.ACTIVE,
        note: dto.note?.trim() || null,
        createdBy: actor.userId,
      },
      visits,
    );
    return { ...toPlanDto(plan), sessions: await this.list({ carePlanId: plan.id }) };
  }

  async listPlans(patientId: string): Promise<CarePlanResponseDto[]> {
    const plans = await this.repo.listPlans(patientId);
    return Promise.all(plans.map(async (p) => ({ ...toPlanDto(p), sessions: await this.list({ carePlanId: p.id }) })));
  }

  private newVisit(v: Partial<NewHomeVisit> & Pick<NewHomeVisit, 'patientId' | 'branchId' | 'serviceType' | 'status' | 'address' | 'createdBy'>): NewHomeVisit {
    return {
      contactPhone: null,
      preferredDate: null,
      preferredTime: null,
      scheduledDate: null,
      scheduledTime: null,
      symptoms: null,
      redFlags: [],
      leadStaffId: null,
      teamStaffIds: [],
      sopCode: null,
      checklist: [],
      carePlanId: null,
      sessionNo: null,
      departedAt: null,
      arrivedAt: null,
      completedAt: null,
      resultNote: null,
      cancelReason: null,
      ...v,
    };
  }

  private async load(actor: HomeVisitActor, id: string): Promise<HomeVisit> {
    const v = await this.repo.findById(id);
    if (!v) throw new NotFoundException(HOME_VISIT_MESSAGES.NOT_FOUND);
    assertBranch(actor, v.branchId);
    return v;
  }

  private async validTeam(branchId: string, leadStaffId: string, teamStaffIds: string[] = []) {
    if (!leadStaffId) throw new BadRequestException(HOME_VISIT_MESSAGES.LEAD_REQUIRED);
    const wanted = [...new Set([leadStaffId, ...teamStaffIds])];
    const valid = await this.repo.staffInBranch(wanted, branchId);
    if (valid.length !== wanted.length) throw new ForbiddenException(HOME_VISIT_MESSAGES.STAFF_NOT_FOUND);
    return { leadStaffId, teamStaffIds: wanted.filter((id) => id !== leadStaffId) };
  }

  private async closePlanIfDone(planId: string) {
    const sessions = await this.repo.list({ carePlanId: planId });
    const open = sessions.some((s) => s.status !== HOME_VISIT_STATUS.COMPLETED && s.status !== HOME_VISIT_STATUS.CANCELLED);
    if (!open) await this.repo.updatePlan(planId, { status: CARE_PLAN_STATUS.COMPLETED });
  }

  private async notify(v: HomeVisit, when?: string) {
    const notice = statusNotice(v.status as HomeVisitStatus, label(v.serviceType), when);
    if (!notice) return;
    await this.notifier
      .notify(v.patientId, { ...notice, homeVisitId: v.id, status: v.status })
      .catch((err: Error) => this.logger.warn(`Gửi thông báo tại nhà lỗi: ${err.message}`));
  }
}
