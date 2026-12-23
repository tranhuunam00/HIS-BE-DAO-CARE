import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { HomeVisitService } from '../home-visit.use-cases';
import type {
  HomeCarePlan,
  HomeVisit,
  HomeVisitFilter,
  IHomeVisitNotifier,
  IHomeVisitRepository,
  NewHomeVisit,
} from '../../../domain/repositories/home-visit.repository.interface';

class FakeRepo implements IHomeVisitRepository {
  visits: HomeVisit[] = [];
  plans: HomeCarePlan[] = [];
  staff = new Map<string, string>([['s-lead', 'b1'], ['s-nurse', 'b1'], ['s-other', 'b2']]);
  private seq = 0;
  async create(input: NewHomeVisit) {
    const v = { ...input, id: `v${++this.seq}`, code: `TN-${this.seq}`, createdAt: new Date() };
    this.visits.push(v);
    return v;
  }
  async createPlanWithVisits(plan: Omit<HomeCarePlan, 'id' | 'createdAt'>, visits: NewHomeVisit[]) {
    const p = { ...plan, id: `p${++this.seq}`, createdAt: new Date() };
    this.plans.push(p);
    for (const v of visits) await this.create({ ...v, carePlanId: p.id });
    return p;
  }
  async findById(id: string) {
    return this.visits.find((v) => v.id === id) ?? null;
  }
  async list(f: HomeVisitFilter) {
    return this.visits
      .filter((v) => (!f.ids || f.ids.includes(v.id)) && (!f.carePlanId || v.carePlanId === f.carePlanId) && (!f.patientIds || f.patientIds.includes(v.patientId)))
      .map((v) => ({ ...v, patientName: null, patientPhone: null, branchName: null, leadStaffName: null, teamStaffNames: [] }));
  }
  async update(id: string, patch: Partial<HomeVisit>) {
    Object.assign(this.visits.find((v) => v.id === id)!, patch);
  }
  async findPlan(id: string) {
    return this.plans.find((p) => p.id === id) ?? null;
  }
  async listPlans(patientId: string) {
    return this.plans.filter((p) => p.patientId === patientId);
  }
  async updatePlan(id: string, patch: Partial<HomeCarePlan>) {
    Object.assign(this.plans.find((p) => p.id === id)!, patch);
  }
  async staffInBranch(ids: string[], branchId: string) {
    return ids.filter((id) => this.staff.get(id) === branchId);
  }
  async sopStepTitles() {
    return ['Xác minh', 'Thực hiện'];
  }
}

const TODAY = '2026-12-23';
const base = { patientId: 'pt1', branchId: 'b1', serviceType: 'DRESSING_SUTURE', address: '12 Nguyễn Trãi, Hà Nội' };

function setup() {
  const repo = new FakeRepo();
  const notifier: jest.Mocked<IHomeVisitNotifier> = { notify: jest.fn().mockResolvedValue(undefined) };
  return { repo, notifier, service: new HomeVisitService(repo, notifier) };
}

describe('HomeVisitService', () => {
  it('có dấu hiệu cấp cứu → lưu EMERGENCY_115, không checklist, báo gọi 115', async () => {
    const { service } = setup();
    const out = await service.request({ userId: 'u1' }, { ...base, redFlags: ['BREATHING'] }, TODAY);
    expect(out.emergency).toBe(true);
    expect(out.emergencyPhone).toBe('115');
    expect(out.request.status).toBe('EMERGENCY_115');
    expect(out.request.checklist).toEqual([]);
  });

  it('tiếp nhận bình thường → NEW, checklist theo SOP; mã dấu hiệu lạ / ngày qua → 400', async () => {
    const { service } = setup();
    const out = await service.request({ userId: 'u1' }, { ...base, preferredDate: '2026-12-24' }, TODAY);
    expect(out.request).toMatchObject({ status: 'NEW', sopCode: 'SOP-DV-03', serviceLabel: 'Thay băng, cắt chỉ tại nhà' });
    expect(out.request.checklist.map((c) => c.title)).toEqual(['Xác minh', 'Thực hiện']);
    await expect(service.request({ userId: 'u1' }, { ...base, redFlags: ['X'] }, TODAY)).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.request({ userId: 'u1' }, { ...base, preferredDate: '2026-12-01' }, TODAY)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('nhân viên ngoài chi nhánh không tạo / xem được', async () => {
    const { service } = setup();
    await expect(service.request({ userId: 'u1', branchIds: ['b2'] }, base, TODAY)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('chuyến đi đủ vòng: phân công → lên đường → đến → hoàn tất (checklist phải xong), có báo người bệnh', async () => {
    const { service, notifier } = setup();
    const { request } = await service.request({ userId: 'u1' }, base, TODAY);
    const actor = { userId: 'staff', branchIds: ['b1'] };
    await expect(service.assign(actor, request.id, { leadStaffId: 's-other', scheduledDate: '2026-12-24', scheduledTime: '09:00' }, TODAY)).rejects.toBeInstanceOf(ForbiddenException);
    const assigned = await service.assign(actor, request.id, { leadStaffId: 's-lead', teamStaffIds: ['s-nurse', 's-lead'], scheduledDate: '2026-12-24', scheduledTime: '09:00' }, TODAY);
    expect(assigned).toMatchObject({ status: 'SCHEDULED', leadStaffId: 's-lead', teamStaffIds: ['s-nurse'] });
    await expect(service.changeStatus(actor, request.id, 'ARRIVED')).rejects.toBeInstanceOf(BadRequestException);
    await service.changeStatus(actor, request.id, 'ON_THE_WAY');
    await service.changeStatus(actor, request.id, 'ARRIVED');
    await expect(service.changeStatus(actor, request.id, 'COMPLETED')).rejects.toBeInstanceOf(BadRequestException);
    await service.toggleChecklist(actor, request.id, 0, true);
    const done1 = await service.toggleChecklist(actor, request.id, 1, true);
    expect(done1.checklist.every((c) => c.done && c.doneBy === 'staff')).toBe(true);
    const done = await service.changeStatus(actor, request.id, 'COMPLETED', 'Vết thương khô');
    expect(done).toMatchObject({ status: 'COMPLETED', resultNote: 'Vết thương khô' });
    expect(done.departedAt).toBeTruthy();
    expect(notifier.notify.mock.calls.map((c) => c[1].status)).toEqual(['SCHEDULED', 'ON_THE_WAY', 'COMPLETED']);
  });

  it('hủy phải có lý do; người bệnh chỉ hủy được khi đội chưa lên đường', async () => {
    const { service } = setup();
    const { request } = await service.request({ userId: 'u1' }, base, TODAY);
    await expect(service.changeStatus({ userId: 's' }, request.id, 'CANCELLED', ' ')).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.cancelByPatient(['other'], 'u1', request.id, 'bận')).rejects.toBeInstanceOf(NotFoundException);
    const out = await service.cancelByPatient(['pt1'], 'u1', request.id, 'Bận việc');
    expect(out).toMatchObject({ status: 'CANCELLED', cancelReason: 'Bận việc' });
  });

  it('kế hoạch nhiều buổi: tạo đủ buổi đã phân công; hết buổi mở → kế hoạch COMPLETED', async () => {
    const { service, repo } = setup();
    const plan = await service.createPlan(
      { userId: 'doc', branchIds: ['b1'] },
      { ...base, title: 'Thay băng 3 buổi', totalSessions: 3, intervalDays: 2, startDate: '2026-12-24', startTime: '08:30', leadStaffId: 's-nurse' },
      TODAY,
    );
    expect(plan.sessions?.map((s) => [s.sessionNo, s.scheduledDate, s.status])).toEqual([
      [1, '2026-12-24', 'SCHEDULED'],
      [2, '2026-12-26', 'SCHEDULED'],
      [3, '2026-12-28', 'SCHEDULED'],
    ]);
    for (const s of plan.sessions!) await service.changeStatus({ userId: 'doc' }, s.id, 'CANCELLED', 'Người bệnh nhập viện');
    expect(repo.plans[0].status).toBe('COMPLETED');
  });
});
