import { randomUUID } from 'crypto';
import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CARE_MESSAGES,
  COUNTER_SOURCE,
  REFERRAL_COMPLETION_TARGET,
  REFERRAL_LINK_TTL_HOURS,
  REFERRAL_PRIORITY,
  REFERRAL_STATUS,
  VITAL_TYPE,
  type ReferralPriority,
  type ReferralStatus,
} from '../../domain/constants/care.constants';
import type {
  HomeVital,
  Referral,
  ReferralAttachment,
} from '../../domain/entities/care.models';
import {
  buildReferralCode,
  generateOtp,
  isReferralClosed,
  isReferralLinkExpired,
  percent,
  nextReferralSeq,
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
import { ageOf, assertStaff, type CareUser } from './care.context';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
const HOME_BP_DAYS = 30;

export interface CreateReferralInput {
  patientId: string;
  visitId?: string | null;
  specialty: string;
  partnerFacilityId?: string | null;
  partnerName: string;
  priority?: ReferralPriority;
  reason: string;
  diagnosisCodes?: string[];
  currentMedications?: string | null;
  attachments?: ReferralAttachment[];
}

export interface CounterReferralInput {
  diagnosis: string;
  treatment?: string | null;
  recommendation?: string | null;
  attachmentUrl?: string | null;
}

/** Dữ liệu nhạy cảm không trả cho nhân viên đọc danh sách (OTP chỉ người bệnh giữ). */
export function stripSecrets(r: Referral): Omit<Referral, 'otpCode'> {
  const copy: Partial<Referral> = { ...r };
  delete copy.otpCode;
  return copy as Omit<Referral, 'otpCode'>;
}

@Injectable()
export class CreateReferralUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, input: CreateReferralInput) {
    assertStaff(this.access, user);
    const patient = await this.repo.getPatient(input.patientId);
    if (!patient) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    if (
      !input.specialty?.trim() ||
      !input.partnerName?.trim() ||
      !input.reason?.trim()
    ) {
      throw new BadRequestException(
        'Cần chọn chuyên khoa, nơi nhận và nhập lý do chuyển tuyến',
      );
    }
    const now = this.clock.now();
    const yymm = buildReferralCode(now, 0).slice(0, -5);
    const seq = nextReferralSeq(
      await this.repo.listReferralCodesWithPrefix(yymm),
    );
    const staff = await this.repo.getStaffByUserId(user.sub);
    const household = await this.repo.findHouseholdByPatient(input.patientId);

    const meds =
      input.currentMedications ??
      ((await this.repo.currentMedications(input.patientId))
        .map((m) => [m.name, m.instruction].filter(Boolean).join(' '))
        .join(' · ') ||
        null);

    const referral = await this.repo.createReferral({
      code: buildReferralCode(now, seq),
      patientId: input.patientId,
      visitId: input.visitId ?? null,
      branchId: household?.branchId ?? null,
      fromDoctorId: staff?.id ?? null,
      specialty: input.specialty.trim(),
      partnerFacilityId: input.partnerFacilityId ?? null,
      partnerName: input.partnerName.trim(),
      priority: input.priority ?? REFERRAL_PRIORITY.ROUTINE,
      reason: input.reason.trim(),
      diagnosisCodes: input.diagnosisCodes ?? [],
      currentMedications: meds,
      attachments: input.attachments ?? [],
      status: REFERRAL_STATUS.SENT,
      accessToken: randomUUID(),
      accessExpiresAt: new Date(
        now.getTime() + REFERRAL_LINK_TTL_HOURS * MS_PER_HOUR,
      ),
      otpCode: generateOtp(),
      counterDiagnosis: null,
      counterTreatment: null,
      counterRecommendation: null,
      counterAttachmentUrl: null,
      counterSource: null,
      counterAt: null,
      reviewedAt: null,
      reviewedByName: null,
      reviewNote: null,
      remindedAt: null,
      accessLog: [],
    });
    return stripSecrets(referral);
  }
}

@Injectable()
export class ListReferralsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
  ) {}

  async execute(
    user: CareUser,
    filter: { status?: ReferralStatus; patientId?: string; branchId?: string },
  ) {
    assertStaff(this.access, user);
    const all = await this.repo.listReferrals({
      patientIds: filter.patientId ? [filter.patientId] : undefined,
      branchId: filter.branchId,
    });
    const active = all.filter((r) => r.status !== REFERRAL_STATUS.CANCELLED);
    const closed = active.filter(
      (r) => r.status === REFERRAL_STATUS.REVIEWED,
    ).length;
    const items = filter.status
      ? all.filter((r) => r.status === filter.status)
      : all;
    return {
      items: items.map(stripSecrets),
      completionRate: percent(closed, active.length),
      completionTarget: REFERRAL_COMPLETION_TARGET,
      pendingReview: active.filter(
        (r) => r.status === REFERRAL_STATUS.COUNTER_REFERRED,
      ).length,
    };
  }
}

/** Người bệnh xem phiếu của mình – kèm OTP để đưa bác sĩ chuyên khoa. */
@Injectable()
export class ListPatientReferralsUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, patientId: string) {
    await this.access.assertCanAccessPatient(user, patientId);
    const now = this.clock.now();
    const list = await this.repo.listReferrals({ patientIds: [patientId] });
    return list.map((r) => {
      const expired = isReferralLinkExpired(r, now);
      // OTP chỉ hiện khi phiếu còn hiệu lực và chưa khép vòng
      const showOtp = !expired && !isReferralClosed(r);
      return {
        ...r,
        otpCode: showOtp ? r.otpCode : null,
        accessToken: showOtp ? r.accessToken : null,
        isExpired: expired,
      };
    });
  }
}

@Injectable()
export class ReviewReferralUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, id: string, note?: string | null) {
    assertStaff(this.access, user);
    const r = await this.repo.getReferral(id);
    if (!r) throw new NotFoundException(CARE_MESSAGES.REFERRAL_NOT_FOUND);
    if (r.status !== REFERRAL_STATUS.COUNTER_REFERRED)
      throw new BadRequestException(CARE_MESSAGES.REFERRAL_NOT_COUNTERED);
    const staff = await this.repo.getStaffByUserId(user.sub);
    await this.repo.updateReferral(id, {
      status: REFERRAL_STATUS.REVIEWED,
      reviewedAt: this.clock.now(),
      reviewedByName: staff
        ? staffDisplayName(staff.fullName, staff.title)
        : null,
      reviewNote: note ?? null,
    });
    return stripSecrets((await this.repo.getReferral(id))!);
  }
}

/** Nhắc người bệnh đi khám (chưa có SMS: ghi thời điểm nhắc, app hiện nhắc). */
@Injectable()
export class RemindReferralUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, id: string) {
    assertStaff(this.access, user);
    const r = await this.repo.getReferral(id);
    if (!r) throw new NotFoundException(CARE_MESSAGES.REFERRAL_NOT_FOUND);
    if (isReferralClosed(r))
      throw new BadRequestException(CARE_MESSAGES.REFERRAL_CLOSED);
    const now = this.clock.now();
    // Gia hạn liên kết khi nhắc lại phiếu đã hết hạn
    const patch = isReferralLinkExpired(r, now)
      ? {
          remindedAt: now,
          accessExpiresAt: new Date(
            now.getTime() + REFERRAL_LINK_TTL_HOURS * MS_PER_HOUR,
          ),
          otpCode: generateOtp(),
        }
      : { remindedAt: now };
    await this.repo.updateReferral(id, patch);
    return stripSecrets((await this.repo.getReferral(id))!);
  }
}

/** Người bệnh tự tải kết quả khám chuyên khoa / giấy ra viện. */
@Injectable()
export class PatientCounterUploadUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(
    user: CareUser,
    id: string,
    input: { attachmentUrl: string; note?: string | null },
  ) {
    const r = await this.repo.getReferral(id);
    if (!r) throw new NotFoundException(CARE_MESSAGES.REFERRAL_NOT_FOUND);
    await this.access.assertCanAccessPatient(user, r.patientId);
    if (isReferralClosed(r))
      throw new BadRequestException(CARE_MESSAGES.REFERRAL_CLOSED);
    if (!input.attachmentUrl)
      throw new BadRequestException('Cần tải lên kết quả khám');
    await this.repo.updateReferral(id, {
      status: REFERRAL_STATUS.COUNTER_REFERRED,
      counterSource: COUNTER_SOURCE.PATIENT,
      counterAttachmentUrl: input.attachmentUrl,
      counterDiagnosis:
        r.counterDiagnosis ?? input.note ?? 'Người bệnh tự tải lên kết quả',
      counterAt: this.clock.now(),
    });
    return { ok: true };
  }
}

/** Cổng bác sĩ đối tác: dùng liên kết (token) + OTP người bệnh cung cấp. */
@Injectable()
export class PartnerReferralUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  private async load(token: string): Promise<Referral> {
    const r = await this.repo.getReferralByToken(token);
    if (!r || r.status === REFERRAL_STATUS.CANCELLED)
      throw new NotFoundException(CARE_MESSAGES.REFERRAL_NOT_FOUND);
    if (isReferralLinkExpired(r, this.clock.now()))
      throw new GoneException(CARE_MESSAGES.REFERRAL_LINK_EXPIRED);
    return r;
  }

  private assertOtp(r: Referral, otp: string): void {
    if (!otp || otp.trim() !== r.otpCode)
      throw new ForbiddenException(CARE_MESSAGES.REFERRAL_OTP_INVALID);
  }

  private async log(
    r: Referral,
    action: string,
    ip?: string | null,
  ): Promise<void> {
    await this.repo.updateReferral(r.id, {
      accessLog: [
        ...r.accessLog,
        { at: this.clock.now().toISOString(), action, ip: ip ?? null },
      ],
    });
  }

  /** Chỉ kiểm OTP (dùng trước khi nhận file tải lên). */
  async verifyOtp(token: string, otp: string): Promise<void> {
    const r = await this.load(token);
    this.assertOtp(r, otp);
    if (isReferralClosed(r))
      throw new BadRequestException(CARE_MESSAGES.REFERRAL_CLOSED);
  }

  /** Thông tin tối thiểu trước khi nhập OTP (không chứa dữ liệu y tế). */
  async peek(token: string) {
    const r = await this.load(token);
    return {
      code: r.code,
      specialty: r.specialty,
      partnerName: r.partnerName,
      expiresAt: r.accessExpiresAt,
      status: r.status,
      branchName: r.branch?.name ?? null,
    };
  }

  async open(token: string, otp: string, ip?: string | null) {
    const r = await this.load(token);
    this.assertOtp(r, otp);
    if (r.status === REFERRAL_STATUS.SENT)
      await this.repo.updateReferral(r.id, { status: REFERRAL_STATUS.VIEWED });
    await this.log(r, 'OPEN', ip);
    const now = this.clock.now();
    const allergies = await this.repo.getAllergies(r.patientId);
    const bp: HomeVital[] = await this.repo.listVitals(r.patientId, {
      type: VITAL_TYPE.BLOOD_PRESSURE,
      from: new Date(now.getTime() - HOME_BP_DAYS * MS_PER_DAY),
    });
    const p = r.patient;
    return {
      code: r.code,
      expiresAt: r.accessExpiresAt,
      status:
        r.status === REFERRAL_STATUS.SENT ? REFERRAL_STATUS.VIEWED : r.status,
      patient: p
        ? {
            fullName: p.fullName,
            gender: p.gender,
            age: ageOf(p.dob, now),
            patientCode: p.patientCode,
          }
        : null,
      specialty: r.specialty,
      priority: r.priority,
      partnerName: r.partnerName,
      fromDoctor: r.fromDoctor
        ? { fullName: r.fromDoctor.fullName, title: r.fromDoctor.title ?? null }
        : null,
      branch: r.branch
        ? { name: r.branch.name, hotline: r.branch.hotline ?? null }
        : null,
      allergies,
      diagnosisCodes: r.diagnosisCodes,
      reason: r.reason,
      currentMedications: r.currentMedications,
      attachments: r.attachments,
      homeBloodPressure: bp.map((v) => ({
        systolic: v.systolic,
        diastolic: v.diastolic,
        measuredAt: v.measuredAt,
        isAbnormal: v.isAbnormal,
      })),
      counter: r.counterAt
        ? {
            diagnosis: r.counterDiagnosis,
            treatment: r.counterTreatment,
            recommendation: r.counterRecommendation,
            attachmentUrl: r.counterAttachmentUrl,
            at: r.counterAt,
          }
        : null,
    };
  }

  async counter(
    token: string,
    otp: string,
    input: CounterReferralInput,
    ip?: string | null,
  ) {
    const r = await this.load(token);
    this.assertOtp(r, otp);
    if (isReferralClosed(r))
      throw new BadRequestException(CARE_MESSAGES.REFERRAL_CLOSED);
    if (!input.diagnosis?.trim())
      throw new BadRequestException('Cần nhập chẩn đoán chuyên khoa');
    await this.repo.updateReferral(r.id, {
      status: REFERRAL_STATUS.COUNTER_REFERRED,
      counterSource: COUNTER_SOURCE.PARTNER,
      counterDiagnosis: input.diagnosis.trim(),
      counterTreatment: input.treatment ?? null,
      counterRecommendation: input.recommendation ?? null,
      counterAttachmentUrl: input.attachmentUrl ?? r.counterAttachmentUrl,
      counterAt: this.clock.now(),
    });
    const fresh = (await this.repo.getReferral(r.id))!;
    await this.log(fresh, 'COUNTER_REFERRAL', ip);
    return { ok: true, status: REFERRAL_STATUS.COUNTER_REFERRED };
  }
}
