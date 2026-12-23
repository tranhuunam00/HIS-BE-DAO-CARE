import { BadRequestException, NotFoundException } from '@nestjs/common';
import { ListFollowUpCallsUseCase, UpdateFollowUpCallUseCase } from '../follow-up-call.use-cases';
import type { FollowUpCall, IFollowUpCallRepository } from '../../../domain/repositories/follow-up-call.repository.interface';
import { FOLLOW_UP_CALL_STATUS } from '../../../domain/policies/post-visit.policy';

const NOW = new Date('2026-12-23T10:00:00Z');
const call = (over: Partial<FollowUpCall> = {}): FollowUpCall => ({
  id: 'c1', visitId: 'v1', visitCode: 'LK001', patientId: 'p1', patientName: 'A', patientPhone: '090',
  branchId: 'b1', doctorName: 'BS X', diagnosis: 'Viêm họng', dueAt: new Date('2026-12-23T08:00:00Z'),
  status: FOLLOW_UP_CALL_STATUS.PENDING, outcomeNote: null, calledBy: null, calledAt: null, visitEndedAt: null, ...over,
});
const repo = (items: FollowUpCall[]): jest.Mocked<IFollowUpCallRepository> => ({
  list: jest.fn().mockResolvedValue(items),
  findById: jest.fn(async (id: string) => items.find((i) => i.id === id) ?? null),
  update: jest.fn().mockResolvedValue(undefined),
});

describe('ListFollowUpCallsUseCase', () => {
  it('mặc định chỉ lấy việc chưa xong, sắp theo hạn, đánh dấu đến hạn', async () => {
    const r = repo([
      call({ id: 'late', dueAt: new Date('2026-12-24T08:00:00Z') }),
      call({ id: 'done', status: FOLLOW_UP_CALL_STATUS.DONE }),
      call({ id: 'early', status: FOLLOW_UP_CALL_STATUS.NO_ANSWER }),
    ]);
    const out = await new ListFollowUpCallsUseCase(r).execute(['b1'], undefined, NOW);
    expect(out.map((c) => c.id)).toEqual(['early', 'late']);
    expect(out[0].isDue).toBe(true);
    expect(out[1].isDue).toBe(false);
  });

  it('trạng thái lạ → 400', async () => {
    await expect(new ListFollowUpCallsUseCase(repo([])).execute(undefined, 'XYZ')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('UpdateFollowUpCallUseCase', () => {
  it('ghi kết quả đã gọi kèm ghi chú', async () => {
    const r = repo([call()]);
    const out = await new UpdateFollowUpCallUseCase(r).execute('c1', { status: 'DONE', note: ' Đã đỡ sốt ' }, { userId: 'u1', branchIds: ['b1'] }, NOW);
    expect(r.update).toHaveBeenCalledWith('c1', { status: 'DONE', outcomeNote: 'Đã đỡ sốt', calledBy: 'u1', calledAt: NOW });
    expect(out.status).toBe('DONE');
  });

  it('không nghe máy thì không cần ghi chú', async () => {
    const r = repo([call()]);
    await new UpdateFollowUpCallUseCase(r).execute('c1', { status: 'NO_ANSWER' }, { userId: 'u1', branchIds: undefined }, NOW);
    expect(r.update).toHaveBeenCalled();
  });

  it('thiếu ghi chú khi đã gọi → 400', async () => {
    await expect(
      new UpdateFollowUpCallUseCase(repo([call()])).execute('c1', { status: 'DONE', note: '  ' }, { userId: 'u1', branchIds: undefined }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('chi nhánh ngoài phạm vi → 404', async () => {
    await expect(
      new UpdateFollowUpCallUseCase(repo([call()])).execute('c1', { status: 'NO_ANSWER' }, { userId: 'u1', branchIds: ['b2'] }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('việc đã đóng → 400', async () => {
    await expect(
      new UpdateFollowUpCallUseCase(repo([call({ status: FOLLOW_UP_CALL_STATUS.DONE })])).execute('c1', { status: 'NO_ANSWER' }, { userId: 'u1', branchIds: undefined }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
