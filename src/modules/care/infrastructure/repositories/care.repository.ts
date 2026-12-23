import { formatMedicationName } from '../../../clinical/domain/policies/medical-record.policy';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, DataSource, In, MoreThanOrEqual, Repository } from 'typeorm';
import type { VitalType } from '../../domain/constants/care.constants';
import type {
  CareAlert,
  HomeVital,
  Household,
  HouseholdMember,
  MedicalRecordBrief,
  MedicationIntake,
  PatientBrief,
  PersonRef,
  PrescribedMedication,
  Referral,
  ScreeningResult,
  Vaccination,
  VisitBrief,
} from '../../domain/entities/care.models';
import type {
  AlertFilter,
  AlertInput,
  HouseholdInput,
  ICareRepository,
  IntakeInput,
  MemberInput,
  ReferralFilter,
  ReferralInput,
  ScreeningInput,
  VaccinationInput,
  VitalInput,
} from '../../domain/repositories/care.repository.interface';
import {
  CareAlertOrmEntity,
  HomeVitalOrmEntity,
  HouseholdMemberOrmEntity,
  HouseholdOrmEntity,
  MedicationIntakeOrmEntity,
  ReferralOrmEntity,
  ScreeningResultOrmEntity,
  VaccinationOrmEntity,
} from '../database/care.entity';
import { PatientOrmEntity } from '../../../reception/infrastructure/database/patient.entity';
import { AppointmentOrmEntity } from '../../../reception/infrastructure/database/appointment.entity';
import { PatientVisitOrmEntity } from '../../../reception/infrastructure/database/patient-visit.entity';
import { StaffOrmEntity } from '../../../org/infrastructure/database/staff.entity';
import { MedicalRecordOrmEntity } from '../../../clinical/infrastructure/database/medical-record.entity';
import { PrescriptionOrmEntity } from '../../../clinical/infrastructure/database/prescription.entity';
import { PatientAllergyOrmEntity } from '../../../clinical/infrastructure/database/patient-allergy.entity';
import { StaffPublicProfileOrmEntity } from '../../../website/infrastructure/database/staff-public-profile.entity';

/** Danh xưng ngắn theo chức danh (BS., ĐD., KTV.). */
const ROLE_PREFIX: Record<string, string> = {
  DOCTOR: 'BS.',
  NURSE: 'ĐD.',
  TECHNICIAN: 'KTV.',
};

const toPatient = (
  p: PatientOrmEntity | null | undefined,
): PatientBrief | null =>
  p
    ? {
        id: p.id,
        patientCode: p.patientCode,
        fullName: p.fullName,
        dob: p.dob,
        gender: p.gender,
        phone: p.phone,
        avatarUrl: p.avatarUrl,
      }
    : null;

const toStaff = (s: StaffOrmEntity | null | undefined) =>
  s
    ? {
        id: s.id,
        fullName: s.fullName,
        title: ROLE_PREFIX[s.title] ?? null,
        avatarUrl: s.avatarUrl,
      }
    : null;

const toMember = (m: HouseholdMemberOrmEntity): HouseholdMember => ({
  id: m.id,
  householdId: m.householdId,
  patientId: m.patientId,
  displayName: m.displayName,
  relation: m.relation as HouseholdMember['relation'],
  access: m.access as HouseholdMember['access'],
  isDeceased: m.isDeceased,
  note: m.note,
  bpThresholdSys: m.bpThresholdSys,
  bpThresholdDia: m.bpThresholdDia,
  glucoseThreshold: m.glucoseThreshold,
  dischargedAt: m.dischargedAt,
  patient: toPatient(m.patient),
});

const RELATION_ORDER = [
  'OWNER',
  'SPOUSE',
  'PARENT',
  'GRANDPARENT',
  'SIBLING',
  'CHILD',
  'CHILD_IN_LAW',
  'GRANDCHILD',
  'OTHER',
];

const toHousehold = (h: HouseholdOrmEntity): Household => ({
  id: h.id,
  code: h.code,
  name: h.name,
  branchId: h.branchId,
  primaryDoctorId: h.primaryDoctorId,
  primaryNurseId: h.primaryNurseId,
  environmentNote: h.environmentNote,
  createdAt: h.createdAt,
  members: (h.members ?? [])
    .map(toMember)
    .sort(
      (a, b) =>
        RELATION_ORDER.indexOf(a.relation) - RELATION_ORDER.indexOf(b.relation),
    ),
  branch: h.branch
    ? { id: h.branch.id, name: h.branch.name, hotline: h.branch.hotline }
    : null,
  primaryDoctor: toStaff(h.primaryDoctor),
  primaryNurse: toStaff(h.primaryNurse),
});

const toVital = (v: HomeVitalOrmEntity): HomeVital => ({
  id: v.id,
  patientId: v.patientId,
  type: v.type as VitalType,
  systolic: v.systolic,
  diastolic: v.diastolic,
  value: v.value,
  unit: v.unit,
  source: v.source as HomeVital['source'],
  isAbnormal: v.isAbnormal,
  measuredAt: v.measuredAt,
  note: v.note,
});

const toAlert = (a: CareAlertOrmEntity): CareAlert => ({
  id: a.id,
  patientId: a.patientId,
  householdId: a.householdId,
  level: a.level as CareAlert['level'],
  kind: a.kind as CareAlert['kind'],
  message: a.message,
  status: a.status as CareAlert['status'],
  slaDueAt: a.slaDueAt,
  handledAt: a.handledAt,
  handledByName: a.handledByName,
  note: a.note,
  createdAt: a.createdAt,
  patient: toPatient(a.patient),
});

const toReferral = (r: ReferralOrmEntity): Referral => ({
  id: r.id,
  code: r.code,
  patientId: r.patientId,
  visitId: r.visitId,
  branchId: r.branchId,
  fromDoctorId: r.fromDoctorId,
  specialty: r.specialty,
  partnerFacilityId: r.partnerFacilityId,
  partnerName: r.partnerName,
  priority: r.priority as Referral['priority'],
  reason: r.reason,
  diagnosisCodes: r.diagnosisCodes ?? [],
  currentMedications: r.currentMedications,
  attachments: r.attachments ?? [],
  status: r.status as Referral['status'],
  accessToken: r.accessToken,
  accessExpiresAt: r.accessExpiresAt,
  otpCode: r.otpCode,
  counterDiagnosis: r.counterDiagnosis,
  counterTreatment: r.counterTreatment,
  counterRecommendation: r.counterRecommendation,
  counterAttachmentUrl: r.counterAttachmentUrl,
  counterSource: r.counterSource as Referral['counterSource'],
  counterAt: r.counterAt,
  reviewedAt: r.reviewedAt,
  reviewedByName: r.reviewedByName,
  reviewNote: r.reviewNote,
  remindedAt: r.remindedAt,
  accessLog: r.accessLog ?? [],
  createdAt: r.createdAt,
  patient: toPatient(r.patient),
  fromDoctor: toStaff(r.fromDoctor),
  branch: r.branch
    ? { id: r.branch.id, name: r.branch.name, hotline: r.branch.hotline }
    : null,
});

const HOUSEHOLD_RELATIONS = {
  members: { patient: true },
  branch: true,
  primaryDoctor: true,
  primaryNurse: true,
} as const;
const REFERRAL_RELATIONS = {
  patient: true,
  fromDoctor: true,
  branch: true,
} as const;

@Injectable()
export class CareRepository implements ICareRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(HouseholdOrmEntity)
    private readonly households: Repository<HouseholdOrmEntity>,
    @InjectRepository(HouseholdMemberOrmEntity)
    private readonly members: Repository<HouseholdMemberOrmEntity>,
    @InjectRepository(HomeVitalOrmEntity)
    private readonly vitals: Repository<HomeVitalOrmEntity>,
    @InjectRepository(CareAlertOrmEntity)
    private readonly alerts: Repository<CareAlertOrmEntity>,
    @InjectRepository(ReferralOrmEntity)
    private readonly referrals: Repository<ReferralOrmEntity>,
    @InjectRepository(VaccinationOrmEntity)
    private readonly vaccinations: Repository<VaccinationOrmEntity>,
    @InjectRepository(ScreeningResultOrmEntity)
    private readonly screenings: Repository<ScreeningResultOrmEntity>,
    @InjectRepository(MedicationIntakeOrmEntity)
    private readonly intakes: Repository<MedicationIntakeOrmEntity>,
  ) {}

  // ── Hộ gia đình
  async findHouseholdById(id: string): Promise<Household | null> {
    const h = await this.households.findOne({
      where: { id },
      relations: HOUSEHOLD_RELATIONS,
    });
    return h ? toHousehold(h) : null;
  }

  async findHouseholdByPatient(patientId: string): Promise<Household | null> {
    const m = await this.members.findOneBy({ patientId });
    return m ? this.findHouseholdById(m.householdId) : null;
  }

  async listHouseholds(filter: { branchId?: string }): Promise<Household[]> {
    const rows = await this.households.find({
      where: filter.branchId ? { branchId: filter.branchId } : {},
      relations: HOUSEHOLD_RELATIONS,
      order: { createdAt: 'ASC' },
    });
    return rows.map(toHousehold);
  }

  async createHousehold(input: HouseholdInput): Promise<Household> {
    const saved = await this.households.save(this.households.create(input));
    return (await this.findHouseholdById(saved.id))!;
  }

  async updateHousehold(
    id: string,
    patch: Partial<HouseholdInput>,
  ): Promise<void> {
    await this.households.update(id, patch);
  }

  countHouseholds(): Promise<number> {
    return this.households.count();
  }

  async findMember(id: string): Promise<HouseholdMember | null> {
    const m = await this.members.findOne({
      where: { id },
      relations: { patient: true },
    });
    return m ? toMember(m) : null;
  }

  async findMemberByPatient(
    patientId: string,
  ): Promise<HouseholdMember | null> {
    const m = await this.members.findOne({
      where: { patientId },
      relations: { patient: true },
    });
    return m ? toMember(m) : null;
  }

  async addMember(input: MemberInput): Promise<HouseholdMember> {
    const saved = await this.members.save(this.members.create(input));
    return (await this.findMember(saved.id))!;
  }

  async updateMember(id: string, patch: Partial<MemberInput>): Promise<void> {
    await this.members.update(id, patch);
  }

  async removeMember(id: string): Promise<void> {
    await this.members.delete(id);
  }

  // ── Người bệnh, nhân viên
  async getPatient(id: string): Promise<PatientBrief | null> {
    return toPatient(
      await this.dataSource.getRepository(PatientOrmEntity).findOneBy({ id }),
    );
  }

  async getStaffByUserId(
    userId: string,
  ): Promise<(PersonRef & { title?: string | null }) | null> {
    const s = await this.dataSource
      .getRepository(StaffOrmEntity)
      .findOneBy({ userId });
    return s
      ? { id: s.id, fullName: s.fullName, title: ROLE_PREFIX[s.title] ?? null }
      : null;
  }

  async getFamilyCapacity(staffId: string): Promise<number | null> {
    const p = await this.dataSource
      .getRepository(StaffPublicProfileOrmEntity)
      .findOneBy({ staffId });
    return p?.familyCapacity ?? null;
  }

  async getFamilyQuota(staffId: string) {
    const [profile, assigned] = await Promise.all([
      this.dataSource.getRepository(StaffPublicProfileOrmEntity).findOneBy({ staffId }),
      this.households.count({ where: { primaryDoctorId: staffId } }),
    ]);
    return { isAccepting: profile?.isAcceptingFamilies ?? true, capacity: profile?.familyCapacity ?? null, assigned };
  }

  // ── Chỉ số
  async createVital(input: VitalInput): Promise<HomeVital> {
    return toVital(await this.vitals.save(this.vitals.create(input)));
  }

  async listVitals(
    patientId: string,
    filter: { type?: VitalType; from?: Date; limit?: number },
  ): Promise<HomeVital[]> {
    const rows = await this.vitals.find({
      where: {
        patientId,
        ...(filter.type ? { type: filter.type } : {}),
        ...(filter.from ? { measuredAt: MoreThanOrEqual(filter.from) } : {}),
      },
      order: { measuredAt: 'DESC' },
      take: filter.limit,
    });
    return rows.map(toVital);
  }

  async latestVitals(patientIds: string[]): Promise<HomeVital[]> {
    if (!patientIds.length) return [];
    const rows = await this.vitals
      .createQueryBuilder('v')
      .distinctOn(['v.patient_id', 'v.type'])
      .where('v.patient_id IN (:...ids)', { ids: patientIds })
      .orderBy('v.patient_id')
      .addOrderBy('v.type')
      .addOrderBy('v.measured_at', 'DESC')
      .getMany();
    return rows.map(toVital);
  }

  // ── Cảnh báo
  async createAlert(input: AlertInput): Promise<CareAlert> {
    const saved = await this.alerts.save(this.alerts.create(input));
    return (await this.getAlert(saved.id))!;
  }

  async getAlert(id: string): Promise<CareAlert | null> {
    const a = await this.alerts.findOne({
      where: { id },
      relations: { patient: true },
    });
    return a ? toAlert(a) : null;
  }

  async listAlerts(filter: AlertFilter): Promise<CareAlert[]> {
    if (filter.patientIds && !filter.patientIds.length) return [];
    const rows = await this.alerts.find({
      where: {
        ...(filter.patientIds ? { patientId: In(filter.patientIds) } : {}),
        ...(filter.statuses ? { status: In(filter.statuses) } : {}),
        ...(filter.kind ? { kind: filter.kind } : {}),
      },
      relations: { patient: true },
      order: { createdAt: 'DESC' },
    });
    return rows.map(toAlert);
  }

  async updateAlert(id: string, patch: Partial<AlertInput>): Promise<void> {
    await this.alerts.update(id, patch);
  }

  // ── Chuyển tuyến
  async listReferralCodesWithPrefix(prefix: string): Promise<string[]> {
    const rows = await this.referrals
      .createQueryBuilder('r')
      .select('r.code', 'code')
      .where('r.code LIKE :p', { p: `${prefix}-%` })
      .getRawMany<{ code: string }>();
    return rows.map((r) => r.code);
  }

  async createReferral(input: ReferralInput): Promise<Referral> {
    const saved = await this.referrals.save(this.referrals.create(input));
    return (await this.getReferral(saved.id))!;
  }

  async getReferral(id: string): Promise<Referral | null> {
    const r = await this.referrals.findOne({
      where: { id },
      relations: REFERRAL_RELATIONS,
    });
    return r ? toReferral(r) : null;
  }

  async getReferralByToken(token: string): Promise<Referral | null> {
    const r = await this.referrals.findOne({
      where: { accessToken: token },
      relations: REFERRAL_RELATIONS,
    });
    return r ? toReferral(r) : null;
  }

  async listReferrals(filter: ReferralFilter): Promise<Referral[]> {
    if (filter.patientIds && !filter.patientIds.length) return [];
    const rows = await this.referrals.find({
      where: {
        ...(filter.patientIds ? { patientId: In(filter.patientIds) } : {}),
        ...(filter.branchId ? { branchId: filter.branchId } : {}),
        ...(filter.statuses ? { status: In(filter.statuses) } : {}),
      },
      relations: REFERRAL_RELATIONS,
      order: { createdAt: 'DESC' },
    });
    return rows.map(toReferral);
  }

  async updateReferral(
    id: string,
    patch: Partial<ReferralInput>,
  ): Promise<void> {
    await this.referrals.update(id, patch);
  }

  // ── Tiêm chủng, sàng lọc, uống thuốc
  async listVaccinations(patientIds: string[]): Promise<Vaccination[]> {
    if (!patientIds.length) return [];
    const rows = await this.vaccinations.find({
      where: { patientId: In(patientIds) },
      order: { administeredAt: 'DESC' },
    });
    return rows.map((v) => ({
      ...v,
      source: v.source as Vaccination['source'],
    }));
  }

  async getVaccination(id: string): Promise<Vaccination | null> {
    const v = await this.vaccinations.findOneBy({ id });
    return v ? { ...v, source: v.source as Vaccination['source'] } : null;
  }

  async createVaccination(input: VaccinationInput): Promise<Vaccination> {
    const v = await this.vaccinations.save(this.vaccinations.create(input));
    return { ...v, source: v.source as Vaccination['source'] };
  }

  async deleteVaccination(id: string): Promise<void> {
    await this.vaccinations.delete(id);
  }

  async listScreenings(patientIds: string[]): Promise<ScreeningResult[]> {
    if (!patientIds.length) return [];
    const rows = await this.screenings.find({
      where: { patientId: In(patientIds) },
      order: { createdAt: 'DESC' },
    });
    return rows.map((s) => ({
      ...s,
      level: s.level as ScreeningResult['level'],
    }));
  }

  async createScreening(input: ScreeningInput): Promise<ScreeningResult> {
    const s = await this.screenings.save(this.screenings.create(input));
    return { ...s, level: s.level as ScreeningResult['level'] };
  }

  async listIntakes(
    patientId: string,
    from: string,
    to: string,
  ): Promise<MedicationIntake[]> {
    const rows = await this.intakes.find({
      where: { patientId, doseDate: Between(from, to) },
      order: { takenAt: 'ASC' },
    });
    return rows.map((i) => ({
      ...i,
      slot: i.slot as MedicationIntake['slot'],
    }));
  }

  async findIntake(
    patientId: string,
    medicationName: string,
    doseDate: string,
    slot: string,
  ): Promise<MedicationIntake | null> {
    const i = await this.intakes.findOneBy({
      patientId,
      medicationName,
      doseDate,
      slot,
    });
    return i ? { ...i, slot: i.slot as MedicationIntake['slot'] } : null;
  }

  async createIntake(input: IntakeInput): Promise<MedicationIntake> {
    const i = await this.intakes.save(this.intakes.create(input));
    return { ...i, slot: i.slot as MedicationIntake['slot'] };
  }

  async deleteIntake(id: string): Promise<void> {
    await this.intakes.delete(id);
  }

  // ── Đọc dữ liệu lâm sàng
  async listVisits(patientIds: string[], since?: Date): Promise<VisitBrief[]> {
    if (!patientIds.length) return [];
    const rows = await this.dataSource
      .getRepository(PatientVisitOrmEntity)
      .find({
        where: {
          patientId: In(patientIds),
          ...(since ? { createdAt: MoreThanOrEqual(since) } : {}),
        },
        relations: { currentDoctor: true, branch: true },
        order: { createdAt: 'DESC' },
      });
    return rows.map((v) => {
      const anyV = v as unknown as Record<string, unknown> &
        PatientVisitOrmEntity;
      return {
        id: v.id,
        patientId: v.patientId,
        visitCode: anyV.visitCode ?? '',
        createdAt: v.createdAt,
        status: v.status,
        doctorId: anyV.currentDoctorId ?? null,
        doctorName: anyV.currentDoctor?.fullName ?? null,
        branchName: (anyV.branch as { name?: string } | null)?.name ?? null,
        symptoms: v.reason ?? null,
        diagnosis: (anyV.diagnosis as string | null) ?? null,
        bloodPressure: v.bloodPressure,
        pulse: v.pulse,
        spo2: v.spo2,
        weight: v.weight,
        height: v.height,
      };
    });
  }

  async listMedicalRecords(
    patientIds: string[],
  ): Promise<MedicalRecordBrief[]> {
    if (!patientIds.length) return [];
    const rows = await this.dataSource
      .getRepository(MedicalRecordOrmEntity)
      .find({
        where: { patientId: In(patientIds) },
        relations: { diagnoses: true },
        order: { updatedAt: 'DESC' },
      });
    return rows.map((r) => ({
      id: r.id,
      visitId: r.visitId,
      patientId: r.patientId,
      subjective: r.subjective,
      objective: r.objective,
      assessment: r.assessment,
      plan: r.plan,
      status: r.status,
      followUpDate: r.followUpDate,
      diagnoses: (r.diagnoses ?? [])
        .sort((a, b) => a.sortOrder - b.sortOrder)
        .map((d) => ({ code: d.code, name: d.name, isPrimary: d.isPrimary })),
      updatedAt: r.updatedAt,
    }));
  }

  async currentMedications(patientId: string): Promise<PrescribedMedication[]> {
    const p = await this.dataSource
      .getRepository(PrescriptionOrmEntity)
      .findOne({
        where: { patientId },
        relations: { items: true },
        order: { createdAt: 'DESC' },
      });
    if (!p) return [];
    return (p.items ?? [])
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((i) => ({
        // Cùng định dạng tên với đơn thuốc trên app (để khớp nút "Đã uống")
        name: formatMedicationName(i.medicationName, i.concentration),
        instruction: i.dosage ?? i.note ?? null,
        prescribedAt: p.createdAt,
      }));
  }

  async getAllergies(patientId: string): Promise<string[]> {
    const rows = await this.dataSource
      .getRepository(PatientAllergyOrmEntity)
      .find({ where: { patientId } });
    return rows.map((a) => a.allergen);
  }

  async listSymptomAttachments(patientId: string) {
    const rows = await this.dataSource
      .getRepository(AppointmentOrmEntity)
      .find({
        where: { patientId },
        order: { appointmentDate: 'DESC', createdAt: 'DESC' },
        take: 10,
      });
    return rows
      .filter((a) => (a.symptomImages?.length ?? 0) > 0)
      .map((a) => ({
        appointmentId: a.id,
        appointmentDate: a.appointmentDate,
        notes: a.notes ?? null,
        images: a.symptomImages ?? [],
      }));
  }
}
