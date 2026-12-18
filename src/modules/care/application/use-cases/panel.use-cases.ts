import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  ALERT_STATUS,
  CARE_MESSAGES,
  OVERDUE_FOLLOW_UP_DAYS,
  QUALITY_TARGETS,
  QUALITY_WINDOW_DAYS,
  REFERRAL_STATUS,
  RISK_TIER,
  type RiskTier,
} from '../../domain/constants/care.constants';
import type {
  CareAlert,
  HomeVital,
  Household,
  HouseholdMember,
  MedicalRecordBrief,
  VisitBrief,
} from '../../domain/entities/care.models';
import {
  assessMember,
  coci,
  formatReading,
  percent,
  worstTier,
  type RiskAssessment,
} from '../../domain/policies/care.policies';
import {
  ICareAccessToken,
  ICareClockToken,
  ICareRepositoryToken,
  type ICareAccess,
  type ICareClock,
  type ICareRepository,
} from '../../domain/repositories/care.repository.interface';
import {
  ageOf,
  assertStaff,
  isoDate,
  relationLabel,
  type CareUser,
} from './care.context';
import { stripSecrets } from './referral.use-cases';

const MS_PER_DAY = 86_400_000;
const ADHERENCE_WINDOW_DAYS = 14;
const CHART_VITAL_DAYS = 90;

interface MemberContext {
  alerts: CareAlert[];
  latest: HomeVital[];
  record: MedicalRecordBrief | null;
  lastVisit: VisitBrief | null;
}

function latestRecordByPatient(
  records: MedicalRecordBrief[],
): Map<string, MedicalRecordBrief> {
  const map = new Map<string, MedicalRecordBrief>();
  for (const r of records) {
    const cur = map.get(r.patientId);
    if (!cur || r.updatedAt > cur.updatedAt) map.set(r.patientId, r);
  }
  return map;
}

function lastVisitByPatient(visits: VisitBrief[]): Map<string, VisitBrief> {
  const map = new Map<string, VisitBrief>();
  for (const v of visits) {
    const cur = map.get(v.patientId);
    if (!cur || v.createdAt > cur.createdAt) map.set(v.patientId, v);
  }
  return map;
}

function assess(
  member: HouseholdMember,
  ctx: MemberContext,
  now: Date,
): RiskAssessment {
  const abnormal = ctx.latest.find((v) => v.isAbnormal) ?? null;
  return assessMember({
    openAlerts: ctx.alerts,
    lastReadingAbnormal: !!abnormal,
    lastAbnormalText: abnormal ? formatReading(abnormal) : null,
    dischargedAt: member.dischargedAt,
    followUpDate: ctx.record?.followUpDate ?? null,
    lastVisitAt: ctx.lastVisit?.createdAt ?? null,
    now,
  });
}

/** Bảng điều khiển hộ gia đình (Care Panel) của BSGĐ. */
const RECENTLY_HANDLED_MS = 24 * 60 * 60 * 1000;

@Injectable()
export class GetCarePanelUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, filter: { branchId?: string }) {
    assertStaff(this.access, user);
    const now = this.clock.now();
    const households = await this.repo.listHouseholds({
      branchId: filter.branchId,
    });
    const patientIds = households.flatMap((h) =>
      h.members.map((m) => m.patientId).filter((id): id is string => !!id),
    );

    const [
      alerts,
      latest,
      records,
      visits,
      referrals,
      screenings,
      vaccinations,
    ] = await Promise.all([
      this.repo.listAlerts({
        patientIds,
        statuses: [ALERT_STATUS.OPEN, ALERT_STATUS.CALLED],
      }),
      this.repo.latestVitals(patientIds),
      this.repo.listMedicalRecords(patientIds),
      this.repo.listVisits(
        patientIds,
        new Date(now.getTime() - QUALITY_WINDOW_DAYS.COCI * MS_PER_DAY),
      ),
      this.repo.listReferrals({ patientIds }),
      this.repo.listScreenings(patientIds),
      this.repo.listVaccinations(patientIds),
    ]);
    const recordMap = latestRecordByPatient(records);
    const visitMap = lastVisitByPatient(visits);

    let overdueChronic = 0;
    let recentDischarge = 0;
    const rows = households.map((h) => {
      const memberRisks = h.members
        .filter((m) => m.patientId && !m.isDeceased)
        .map((m) => {
          const pid = m.patientId!;
          const risk = assess(
            m,
            {
              alerts: alerts.filter((a) => a.patientId === pid),
              latest: latest.filter((v) => v.patientId === pid),
              record: recordMap.get(pid) ?? null,
              lastVisit: visitMap.get(pid) ?? null,
            },
            now,
          );
          if (risk.overdueDays > OVERDUE_FOLLOW_UP_DAYS) overdueChronic += 1;
          return { member: m, risk };
        });
      const tier = worstTier(memberRisks.map((x) => x.risk.tier));
      const worst = memberRisks.find(
        (x) => x.risk.tier === tier && tier !== RISK_TIER.GREEN,
      );
      const discharged = memberRisks.some((x) => x.risk.recentDischarge);
      if (discharged) recentDischarge += 1;
      const lastVisit = h.members
        .map((m) =>
          m.patientId ? visitMap.get(m.patientId)?.createdAt : undefined,
        )
        .filter((d): d is Date => !!d)
        .sort((a, b) => b.getTime() - a.getTime())[0];
      const reasonPrefix =
        worst && worst.member.relation !== 'OWNER'
          ? `${relationLabel(worst.member.relation, worst.member.patient?.gender)}: `
          : '';
      return {
        id: h.id,
        code: h.code,
        name: h.name,
        memberCount: h.members.filter((m) => m.patientId && !m.isDeceased)
          .length,
        tier,
        recentDischarge: discharged,
        reason: worst
          ? `${reasonPrefix}${worst.risk.reason}`
          : 'Ổn định / dự phòng',
        lastVisitAt: lastVisit ?? null,
        nurse: h.primaryNurse ?? null,
        doctor: h.primaryDoctor ?? null,
        ownerPatientId:
          h.members.find((m) => m.relation === 'OWNER')?.patientId ?? null,
      };
    });

    const count = (t: RiskTier) => rows.filter((r) => r.tier === t).length;
    const total = rows.length;

    // COCI: trung bình theo người có ≥ 2 lượt khám trong 90 ngày
    const byPatient = new Map<string, Map<string, number>>();
    for (const v of visits) {
      if (!v.doctorId) continue;
      const m = byPatient.get(v.patientId) ?? new Map<string, number>();
      m.set(v.doctorId, (m.get(v.doctorId) ?? 0) + 1);
      byPatient.set(v.patientId, m);
    }
    const cociValues = [...byPatient.values()]
      .map((m) => coci([...m.values()]))
      .filter((x): x is number => x !== null);
    const cociPct = cociValues.length
      ? Math.round(
          (cociValues.reduce((s, x) => s + x, 0) / cociValues.length) * 100,
        )
      : null;

    const activeRefs = referrals.filter(
      (r) => r.status !== REFERRAL_STATUS.CANCELLED,
    );
    const referralPct = percent(
      activeRefs.filter((r) => r.status === REFERRAL_STATUS.REVIEWED).length,
      activeRefs.length,
    );

    // Tuân thủ dự phòng: thành viên có hoạt động dự phòng (đo tại nhà, sàng lọc, tiêm) trong 14 ngày
    const since = now.getTime() - QUALITY_WINDOW_DAYS.PREVENTION * MS_PER_DAY;
    const active = new Set<string>();
    latest
      .filter((v) => v.measuredAt.getTime() >= since)
      .forEach((v) => active.add(v.patientId));
    screenings
      .filter((s) => s.createdAt.getTime() >= since)
      .forEach((s) => active.add(s.patientId));
    vaccinations
      .filter((v) => new Date(v.administeredAt).getTime() >= since)
      .forEach((v) => active.add(v.patientId));
    const preventionPct = percent(active.size, patientIds.length);

    const staff = await this.repo.getStaffByUserId(user.sub);
    const capacity = staff ? await this.repo.getFamilyCapacity(staff.id) : null;

    const redAlerts = alerts
      // Ô "Cảnh báo đỏ · cần xử lý ngay": chỉ cảnh báo chưa gọi lại, mới nhất trước
      .filter(
        (a) => a.level === RISK_TIER.RED && a.status === ALERT_STATUS.OPEN,
      )
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((a) => ({
        ...a,
        patientAge: ageOf(a.patient?.dob ?? null, now),
        slaRemainingMinutes: a.slaDueAt
          ? Math.round((a.slaDueAt.getTime() - now.getTime()) / 60_000)
          : null,
      }));

    // Cảnh báo đỏ đã gọi lại trong 24 giờ: hiện mờ dưới ô cảnh báo để BS biết đã có người xử lý
    const recentlyHandled = alerts
      .filter(
        (a) =>
          a.level === RISK_TIER.RED &&
          a.status === ALERT_STATUS.CALLED &&
          a.handledAt &&
          now.getTime() - a.handledAt.getTime() <= RECENTLY_HANDLED_MS,
      )
      .map((a) => ({ ...a, patientAge: ageOf(a.patient?.dob ?? null, now) }));

    return {
      generatedAt: now,
      totals: {
        households: total,
        capacity,
        red: count(RISK_TIER.RED),
        yellow: count(RISK_TIER.YELLOW),
        green: count(RISK_TIER.GREEN),
        recentDischarge,
        overdueChronic,
        openRedAlerts: redAlerts.length,
      },
      redAlerts,
      recentlyHandled,
      pendingCounterReferrals: activeRefs
        .filter((r) => r.status === REFERRAL_STATUS.COUNTER_REFERRED)
        .map((r) => ({
          id: r.id,
          code: r.code,
          patient: r.patient ?? null,
          specialty: r.specialty,
          partnerName: r.partnerName,
          counterSource: r.counterSource,
          counterAt: r.counterAt,
        })),
      quality: {
        coci: { value: cociPct, target: QUALITY_TARGETS.COCI },
        referralCompletion: {
          value: referralPct,
          target: QUALITY_TARGETS.REFERRAL_COMPLETION,
        },
        prevention: {
          value: preventionPct,
          target: QUALITY_TARGETS.PREVENTION,
        },
      },
      households: rows.sort((a, b) => {
        const rank = { RED: 0, YELLOW: 1, GREEN: 2 } as const;
        return rank[a.tier] - rank[b.tier];
      }),
    };
  }
}

const INFECTIOUS_CODE_PREFIXES = ['A', 'B', 'J00', 'J01', 'J02', 'J03', 'J04', 'J05', 'J06', 'J09', 'J10', 'J11', 'J12', 'U07'];
const INFECTIOUS_KEYWORDS = /(cúm|sốt xuất huyết|tay chân miệng|thủy đậu|sởi|quai bị|covid|lao phổi|viêm gan [ab]|tiêu chảy nhiễm)/i;

function infectiousInHousehold(
  records: MedicalRecordBrief[],
  household: Household | null,
  now: Date,
): string[] {
  const cutoff = now.getTime() - 30 * MS_PER_DAY;
  const memberName = new Map<string, string>();
  (household?.members ?? []).forEach((m) => {
    if (m.patientId) memberName.set(m.patientId, m.patient?.fullName ?? m.displayName ?? '');
  });
  const matched: string[] = [];
  for (const r of records) {
    if (r.updatedAt.getTime() < cutoff) continue;
    for (const d of r.diagnoses) {
      const code = (d.code ?? '').toUpperCase();
      const hitCode = INFECTIOUS_CODE_PREFIXES.some((p) => code.startsWith(p));
      const hitText = INFECTIOUS_KEYWORDS.test(d.name ?? '');
      if (hitCode || hitText) {
        const who = memberName.get(r.patientId);
        matched.push(who ? `${d.name} (${who})` : d.name);
      }
    }
  }
  return [...new Set(matched)];
}

/** Bệnh án tổng hợp của một người bệnh (SOAP + phả hệ + thuốc + dòng thời gian). */
@Injectable()
export class GetPatientChartUseCase {
  constructor(
    @Inject(ICareRepositoryToken) private readonly repo: ICareRepository,
    @Inject(ICareAccessToken) private readonly access: ICareAccess,
    @Inject(ICareClockToken) private readonly clock: ICareClock,
  ) {}

  async execute(user: CareUser, patientId: string) {
    assertStaff(this.access, user);
    const now = this.clock.now();
    const patient = await this.repo.getPatient(patientId);
    if (!patient) throw new NotFoundException(CARE_MESSAGES.MEMBER_NOT_FOUND);
    const household: Household | null =
      await this.repo.findHouseholdByPatient(patientId);
    const memberIds = household?.members
      .map((m) => m.patientId)
      .filter((id): id is string => !!id) ?? [patientId];

    const [
      alerts,
      latest,
      records,
      visits,
      referrals,
      vaccinations,
      screenings,
      meds,
      allergies,
      vitals,
      symptomAttachments,
    ] = await Promise.all([
      this.repo.listAlerts({ patientIds: memberIds }),
      this.repo.latestVitals(memberIds),
      this.repo.listMedicalRecords(memberIds),
      this.repo.listVisits(memberIds),
      this.repo.listReferrals({ patientIds: [patientId] }),
      this.repo.listVaccinations([patientId]),
      this.repo.listScreenings([patientId]),
      this.repo.currentMedications(patientId),
      this.repo.getAllergies(patientId),
      this.repo.listVitals(patientId, {
        from: new Date(now.getTime() - CHART_VITAL_DAYS * MS_PER_DAY),
      }),
      this.repo.listSymptomAttachments
        ? this.repo.listSymptomAttachments(patientId)
        : Promise.resolve([]),
    ]);
    const recordMap = latestRecordByPatient(records);
    const visitMap = lastVisitByPatient(visits);
    const openAlerts = alerts.filter((a) => a.status !== ALERT_STATUS.RESOLVED);

    const tree = (household?.members ?? []).map((m) => {
      const pid = m.patientId;
      const risk = pid
        ? assess(
            m,
            {
              alerts: openAlerts.filter((a) => a.patientId === pid),
              latest: latest.filter((v) => v.patientId === pid),
              record: recordMap.get(pid) ?? null,
              lastVisit: visitMap.get(pid) ?? null,
            },
            now,
          )
        : null;
      const rec = pid ? recordMap.get(pid) : null;
      return {
        memberId: m.id,
        patientId: pid,
        fullName: m.patient?.fullName ?? m.displayName ?? '',
        relation: m.relation,
        relationLabel: relationLabel(m.relation, m.patient?.gender),
        age: ageOf(m.patient?.dob ?? null, now),
        gender: m.patient?.gender ?? null,
        isDeceased: m.isDeceased,
        note: m.note,
        tier: risk?.tier ?? null,
        mainCondition:
          rec?.diagnoses.find((d) => d.isPrimary)?.name ??
          rec?.diagnoses[0]?.name ??
          null,
      };
    });
    const self = tree.find((t) => t.patientId === patientId);
    const member =
      household?.members.find((m) => m.patientId === patientId) ?? null;

    // Tuân thủ thuốc 14 ngày từ nút "Đã uống"
    const from = isoDate(
      new Date(now.getTime() - (ADHERENCE_WINDOW_DAYS - 1) * MS_PER_DAY),
    );
    const intakes = await this.repo.listIntakes(patientId, from, isoDate(now));
    const medications = meds.map((m) => {
      const start = Math.max(
        new Date(isoDate(m.prescribedAt)).getTime(),
        new Date(from).getTime(),
      );
      const days = Math.max(
        1,
        Math.floor((now.getTime() - start) / MS_PER_DAY) + 1,
      );
      const takenDays = new Set(
        intakes
          .filter((i) => i.medicationName === m.name)
          .map((i) => i.doseDate),
      ).size;
      return {
        ...m,
        adherence: Math.min(
          100,
          Math.round((takenDays / Math.min(days, ADHERENCE_WINDOW_DAYS)) * 100),
        ),
      };
    });

    const ownRecords = records.filter((r) => r.patientId === patientId);
    const timeline = [
      ...visits
        .filter((v) => v.patientId === patientId)
        .map((v) => ({
          at: v.createdAt,
          kind: 'VISIT',
          title: v.diagnosis || v.symptoms || 'Lượt khám',
          detail: v.branchName,
          refId: v.id,
        })),
      ...referrals.map((r) => ({
        at: r.counterAt ?? r.createdAt,
        kind: 'REFERRAL',
        title: `${r.status === REFERRAL_STATUS.COUNTER_REFERRED || r.status === REFERRAL_STATUS.REVIEWED ? 'Hồi chuyển' : 'Chuyển tuyến'} ${r.specialty}`,
        detail: `${r.code} · ${r.partnerName}`,
        refId: r.id,
      })),
      ...vaccinations.map((v) => ({
        at: new Date(v.administeredAt),
        kind: 'VACCINE',
        title: `Tiêm ${v.vaccineName} (mũi ${v.doseNo})`,
        detail: v.place,
        refId: v.id,
      })),
      ...screenings.map((s) => ({
        at: s.createdAt,
        kind: 'SCREENING',
        title: `Tự sàng lọc: ${s.toolName}`,
        detail: s.summary,
        refId: s.id,
      })),
    ].sort((a, b) => b.at.getTime() - a.at.getTime());

    return {
      patient: { ...patient, age: ageOf(patient.dob, now) },
      household: household
        ? {
            id: household.id,
            code: household.code,
            name: household.name,
            environmentNote: household.environmentNote,
            primaryDoctor: household.primaryDoctor ?? null,
            primaryNurse: household.primaryNurse ?? null,
            branch: household.branch ?? null,
          }
        : null,
      tier: self?.tier ?? null,
      member: member
        ? {
            id: member.id,
            bpThresholdSys: member.bpThresholdSys,
            bpThresholdDia: member.bpThresholdDia,
            glucoseThreshold: member.glucoseThreshold,
            dischargedAt: member.dischargedAt,
          }
        : null,
      allergies,
      familyTree: tree,
      alerts: alerts.filter((a) => a.patientId === patientId),
      vitals,
      latestVitals: latest.filter((v) => v.patientId === patientId),
      medications,
      records: ownRecords.sort(
        (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
      ),
      referrals: referrals.map(stripSecrets),
      vaccinations,
      screenings,
      symptomAttachments,
      infectiousConditions: infectiousInHousehold(records, household, now),
      timeline,
    };
  }
}
