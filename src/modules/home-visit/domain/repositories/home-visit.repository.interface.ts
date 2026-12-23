import type { ChecklistItem } from '../policies/home-visit.policy';

export interface HomeVisit {
  id: string;
  code: string;
  patientId: string;
  branchId: string;
  serviceType: string;
  status: string;
  address: string;
  contactPhone: string | null;
  preferredDate: string | null;
  preferredTime: string | null;
  scheduledDate: string | null;
  scheduledTime: string | null;
  symptoms: string | null;
  redFlags: string[];
  leadStaffId: string | null;
  teamStaffIds: string[];
  sopCode: string | null;
  checklist: ChecklistItem[];
  carePlanId: string | null;
  sessionNo: number | null;
  departedAt: Date | null;
  arrivedAt: Date | null;
  completedAt: Date | null;
  resultNote: string | null;
  cancelReason: string | null;
  createdBy: string;
  createdAt: Date;
}

/** Kèm tên để hiển thị */
export interface HomeVisitView extends HomeVisit {
  patientName: string | null;
  patientPhone: string | null;
  branchName: string | null;
  leadStaffName: string | null;
  teamStaffNames: string[];
}

export type NewHomeVisit = Omit<HomeVisit, 'id' | 'code' | 'createdAt'>;

export interface HomeCarePlan {
  id: string;
  patientId: string;
  branchId: string;
  serviceType: string;
  title: string;
  totalSessions: number;
  intervalDays: number;
  startDate: string;
  status: string;
  note: string | null;
  createdBy: string;
  createdAt: Date;
}

export interface HomeVisitFilter {
  ids?: string[];
  branchIds?: string[];
  patientIds?: string[];
  status?: string;
  date?: string;
  carePlanId?: string;
}

export const IHomeVisitRepositoryToken = 'IHomeVisitRepository';

export interface IHomeVisitRepository {
  create(input: NewHomeVisit): Promise<HomeVisit>;
  createPlanWithVisits(plan: Omit<HomeCarePlan, 'id' | 'createdAt'>, visits: NewHomeVisit[]): Promise<HomeCarePlan>;
  findById(id: string): Promise<HomeVisit | null>;
  list(filter: HomeVisitFilter): Promise<HomeVisitView[]>;
  update(id: string, patch: Partial<HomeVisit>): Promise<void>;
  findPlan(id: string): Promise<HomeCarePlan | null>;
  listPlans(patientId: string): Promise<HomeCarePlan[]>;
  updatePlan(id: string, patch: Partial<HomeCarePlan>): Promise<void>;
  /** Nhân viên đang hoạt động, được làm việc ở chi nhánh (trả về id hợp lệ) */
  staffInBranch(staffIds: string[], branchId: string): Promise<string[]>;
  /** Tiêu đề các bước của quy trình chuẩn trong CMS (rỗng nếu chưa có) */
  sopStepTitles(sopCode: string): Promise<string[]>;
}

/** Gửi thông báo cho người bệnh (socket + push) */
export const IHomeVisitNotifierToken = 'IHomeVisitNotifier';
export interface IHomeVisitNotifier {
  notify(patientId: string, notice: { title: string; body: string; homeVisitId: string; status: string }): Promise<void>;
}
