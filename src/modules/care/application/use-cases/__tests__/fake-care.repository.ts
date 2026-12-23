/* eslint-disable @typescript-eslint/require-await -- repository giả trong bộ nhớ, giữ chữ ký async của interface */
import { ForbiddenException } from '@nestjs/common';
import type {
  CareAlert,
  HomeVital,
  Household,
  HouseholdMember,
  MedicalRecordBrief,
  MedicationIntake,
  PatientBrief,
  PrescribedMedication,
  Referral,
  ScreeningResult,
  Vaccination,
  VisitBrief,
} from '../../../domain/entities/care.models';
import type {
  AlertFilter,
  ICareAccess,
  ICareClock,
  ICareRepository,
  ReferralFilter,
} from '../../../domain/repositories/care.repository.interface';
import type { VitalType } from '../../../domain/constants/care.constants';

let seq = 0;
const nextId = () => `id-${++seq}`;

export class FakeCareRepository implements ICareRepository {
  households: Omit<Household, 'members'>[] = [];
  members: HouseholdMember[] = [];
  patients: PatientBrief[] = [];
  staff: Array<{
    id: string;
    userId: string;
    fullName: string;
    title: string | null;
    capacity: number | null;
    accepting?: boolean;
  }> = [];
  vitals: HomeVital[] = [];
  alerts: CareAlert[] = [];
  referrals: Referral[] = [];
  vaccinations: Vaccination[] = [];
  screenings: ScreeningResult[] = [];
  intakes: MedicationIntake[] = [];
  visits: VisitBrief[] = [];
  records: MedicalRecordBrief[] = [];
  meds: Record<string, PrescribedMedication[]> = {};
  allergies: Record<string, string[]> = {};

  private build(h: Omit<Household, 'members'>): Household {
    return {
      ...h,
      members: this.members
        .filter((m) => m.householdId === h.id)
        .map((m) => ({
          ...m,
          patient: this.patients.find((p) => p.id === m.patientId) ?? null,
        })),
    };
  }

  async findHouseholdById(id: string) {
    const h = this.households.find((x) => x.id === id);
    return h ? this.build(h) : null;
  }
  async findHouseholdByPatient(patientId: string) {
    const m = this.members.find((x) => x.patientId === patientId);
    return m ? this.findHouseholdById(m.householdId) : null;
  }
  async listHouseholds(f: { branchId?: string }) {
    return this.households
      .filter((h) => !f.branchId || h.branchId === f.branchId)
      .map((h) => this.build(h));
  }
  async createHousehold(input: Omit<Household, 'id' | 'members'>) {
    const h = { ...input, id: nextId() };
    this.households.push(h);
    return this.build(h);
  }
  async updateHousehold(id: string, patch: Partial<Household>) {
    Object.assign(this.households.find((h) => h.id === id)!, patch);
  }
  async countHouseholds() {
    return this.households.length;
  }
  async findMember(id: string) {
    return this.members.find((m) => m.id === id) ?? null;
  }
  async findMemberByPatient(patientId: string) {
    return this.members.find((m) => m.patientId === patientId) ?? null;
  }
  async addMember(input: Omit<HouseholdMember, 'id'>) {
    const m = { ...input, id: nextId() };
    this.members.push(m);
    return m;
  }
  async updateMember(id: string, patch: Partial<HouseholdMember>) {
    Object.assign(this.members.find((m) => m.id === id)!, patch);
  }
  async removeMember(id: string) {
    this.members = this.members.filter((m) => m.id !== id);
  }
  async getPatient(id: string) {
    return this.patients.find((p) => p.id === id) ?? null;
  }
  async getStaffByUserId(userId: string) {
    const s = this.staff.find((x) => x.userId === userId);
    return s ? { id: s.id, fullName: s.fullName, title: s.title } : null;
  }
  async getFamilyQuota(staffId: string) {
    const s = this.staff.find((x) => x.id === staffId);
    return {
      isAccepting: s?.accepting ?? true,
      capacity: s?.capacity ?? null,
      assigned: this.households.filter((h) => h.primaryDoctorId === staffId).length,
    };
  }
  async getFamilyCapacity(staffId: string) {
    return this.staff.find((s) => s.id === staffId)?.capacity ?? null;
  }
  async createVital(input: Omit<HomeVital, 'id'>) {
    const v = { ...input, id: nextId() };
    this.vitals.push(v);
    return v;
  }
  async listVitals(
    patientId: string,
    f: { type?: VitalType; from?: Date; limit?: number },
  ) {
    const rows = this.vitals
      .filter(
        (v) =>
          v.patientId === patientId &&
          (!f.type || v.type === f.type) &&
          (!f.from || v.measuredAt >= f.from),
      )
      .sort((a, b) => b.measuredAt.getTime() - a.measuredAt.getTime());
    return f.limit ? rows.slice(0, f.limit) : rows;
  }
  async latestVitals(patientIds: string[]) {
    const out: HomeVital[] = [];
    for (const pid of patientIds) {
      const byType = new Map<string, HomeVital>();
      for (const v of this.vitals.filter((x) => x.patientId === pid)) {
        const cur = byType.get(v.type);
        if (!cur || v.measuredAt > cur.measuredAt) byType.set(v.type, v);
      }
      out.push(...byType.values());
    }
    return out;
  }
  async createAlert(input: Omit<CareAlert, 'id' | 'createdAt'>) {
    const a: CareAlert = {
      ...input,
      id: nextId(),
      createdAt: new Date(),
      patient: this.patients.find((p) => p.id === input.patientId) ?? null,
    };
    this.alerts.push(a);
    return a;
  }
  async getAlert(id: string) {
    return this.alerts.find((a) => a.id === id) ?? null;
  }
  async listAlerts(f: AlertFilter) {
    return this.alerts.filter(
      (a) =>
        (!f.patientIds || f.patientIds.includes(a.patientId)) &&
        (!f.statuses || f.statuses.includes(a.status)) &&
        (!f.kind || a.kind === f.kind),
    );
  }
  async updateAlert(id: string, patch: Partial<CareAlert>) {
    Object.assign(this.alerts.find((a) => a.id === id)!, patch);
  }
  async listReferralCodesWithPrefix(prefix: string) {
    return this.referrals
      .filter((r) => r.code.startsWith(`${prefix}-`))
      .map((r) => r.code);
  }
  async createReferral(input: Omit<Referral, 'id' | 'createdAt'>) {
    const r: Referral = {
      ...input,
      id: nextId(),
      createdAt: new Date(),
      patient: this.patients.find((p) => p.id === input.patientId) ?? null,
    };
    this.referrals.push(r);
    return r;
  }
  async getReferral(id: string) {
    return this.referrals.find((r) => r.id === id) ?? null;
  }
  async getReferralByToken(token: string) {
    return this.referrals.find((r) => r.accessToken === token) ?? null;
  }
  async listReferrals(f: ReferralFilter) {
    return this.referrals.filter(
      (r) =>
        (!f.patientIds || f.patientIds.includes(r.patientId)) &&
        (!f.statuses || f.statuses.includes(r.status)),
    );
  }
  async updateReferral(id: string, patch: Partial<Referral>) {
    Object.assign(this.referrals.find((r) => r.id === id)!, patch);
  }
  async listVaccinations(patientIds: string[]) {
    return this.vaccinations.filter((v) => patientIds.includes(v.patientId));
  }
  async getVaccination(id: string) {
    return this.vaccinations.find((v) => v.id === id) ?? null;
  }
  async createVaccination(input: Omit<Vaccination, 'id' | 'createdAt'>) {
    const v = { ...input, id: nextId(), createdAt: new Date() };
    this.vaccinations.push(v);
    return v;
  }
  async deleteVaccination(id: string) {
    this.vaccinations = this.vaccinations.filter((v) => v.id !== id);
  }
  async listScreenings(patientIds: string[]) {
    return this.screenings.filter((s) => patientIds.includes(s.patientId));
  }
  async createScreening(input: Omit<ScreeningResult, 'id' | 'createdAt'>) {
    const s = { ...input, id: nextId(), createdAt: new Date() };
    this.screenings.push(s);
    return s;
  }
  async listIntakes(patientId: string, from: string, to: string) {
    return this.intakes.filter(
      (i) =>
        i.patientId === patientId && i.doseDate >= from && i.doseDate <= to,
    );
  }
  async findIntake(
    patientId: string,
    medicationName: string,
    doseDate: string,
    slot: string,
  ) {
    return (
      this.intakes.find(
        (i) =>
          i.patientId === patientId &&
          i.medicationName === medicationName &&
          i.doseDate === doseDate &&
          i.slot === slot,
      ) ?? null
    );
  }
  async createIntake(input: Omit<MedicationIntake, 'id'>) {
    const i = { ...input, id: nextId() };
    this.intakes.push(i);
    return i;
  }
  async deleteIntake(id: string) {
    this.intakes = this.intakes.filter((i) => i.id !== id);
  }
  async listVisits(patientIds: string[], since?: Date) {
    return this.visits.filter(
      (v) =>
        patientIds.includes(v.patientId) && (!since || v.createdAt >= since),
    );
  }
  async listMedicalRecords(patientIds: string[]) {
    return this.records.filter((r) => patientIds.includes(r.patientId));
  }
  async currentMedications(patientId: string) {
    return this.meds[patientId] ?? [];
  }
  async getAllergies(patientId: string) {
    return this.allergies[patientId] ?? [];
  }
}

/** Quyền truy cập giả: user "patient-*" sở hữu danh sách hồ sơ cấu hình sẵn; còn lại là nhân viên. */
export class FakeAccess implements ICareAccess {
  owned: Record<string, string[]> = {};
  isPatient(user?: { sub: string; roleName?: string | null } | null) {
    return user?.roleName === 'PATIENT';
  }
  async assertCanAccessPatient(
    user: { sub: string; roleName?: string | null } | undefined,
    patientId: string | null | undefined,
  ) {
    if (!this.isPatient(user)) return;
    if (!patientId || !(this.owned[user!.sub] ?? []).includes(patientId)) {
      throw new ForbiddenException('forbidden');
    }
  }
  async getOwnedPatientIds(user: { sub: string }) {
    return this.owned[user.sub] ?? [];
  }
}

export class FakeClock implements ICareClock {
  constructor(public current = new Date('2026-12-14T09:00:00')) {}
  now() {
    return new Date(this.current);
  }
  advanceMinutes(m: number) {
    this.current = new Date(this.current.getTime() + m * 60_000);
  }
}

export const patient = (
  id: string,
  fullName: string,
  extra: Partial<PatientBrief> = {},
): PatientBrief => ({
  id,
  patientCode: `BN-${id}`,
  fullName,
  dob: '1958-03-02',
  gender: 'FEMALE',
  phone: '0900000000',
  ...extra,
});
