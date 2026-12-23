export interface FollowUpCall {
  id: string;
  visitId: string;
  visitCode: string | null;
  patientId: string;
  patientName: string | null;
  patientPhone: string | null;
  branchId: string;
  doctorName: string | null;
  diagnosis: string | null;
  dueAt: Date;
  status: string;
  outcomeNote: string | null;
  calledBy: string | null;
  calledAt: Date | null;
  visitEndedAt: Date | null;
}

export interface FollowUpCallFilter {
  branchIds: string[] | undefined;
  status?: string;
  /** Chỉ việc đã đến hạn (due_at <= now) */
  dueBefore?: Date;
}

export const IFollowUpCallRepositoryToken = 'IFollowUpCallRepository';

export interface IFollowUpCallRepository {
  list(filter: FollowUpCallFilter): Promise<FollowUpCall[]>;
  findById(id: string): Promise<FollowUpCall | null>;
  update(id: string, patch: { status: string; outcomeNote: string | null; calledBy: string | null; calledAt: Date }): Promise<void>;
}
