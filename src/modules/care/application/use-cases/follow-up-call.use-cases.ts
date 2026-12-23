import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { FOLLOW_UP_CALL_STATUS, FOLLOW_UP_CALL_STATUSES, type FollowUpCallStatus } from '../../domain/policies/post-visit.policy';
import {
  IFollowUpCallRepositoryToken,
  type FollowUpCall,
  type IFollowUpCallRepository,
} from '../../domain/repositories/follow-up-call.repository.interface';
import { FollowUpCallResponseDto, UpdateFollowUpCallDto } from '../dtos/follow-up-call.dto';

export const FOLLOW_UP_CALL_MESSAGES = {
  NOT_FOUND: 'Không tìm thấy việc gọi hỏi thăm',
  OUT_OF_SCOPE: 'Việc gọi hỏi thăm thuộc chi nhánh ngoài phạm vi tài khoản',
  ALREADY_CLOSED: 'Việc gọi hỏi thăm đã hoàn tất',
  NOTE_REQUIRED: 'Vui lòng ghi tình trạng người bệnh / lý do',
  INVALID_STATUS: 'Trạng thái không hợp lệ',
} as const;

const toDto = (c: FollowUpCall, now: Date): FollowUpCallResponseDto => ({
  id: c.id,
  visitId: c.visitId,
  visitCode: c.visitCode,
  patientId: c.patientId,
  patientName: c.patientName,
  patientPhone: c.patientPhone,
  doctorName: c.doctorName,
  diagnosis: c.diagnosis,
  dueAt: c.dueAt,
  status: c.status,
  outcomeNote: c.outcomeNote,
  calledAt: c.calledAt,
  isDue: c.dueAt.getTime() <= now.getTime(),
});

@Injectable()
export class ListFollowUpCallsUseCase {
  constructor(@Inject(IFollowUpCallRepositoryToken) private readonly repository: IFollowUpCallRepository) {}

  /** Mặc định: việc chưa gọi xong (PENDING + NO_ANSWER), đến hạn trước, sắp xếp theo hạn. */
  async execute(branchIds: string[] | undefined, status?: string, now = new Date()): Promise<FollowUpCallResponseDto[]> {
    if (status && !FOLLOW_UP_CALL_STATUSES.includes(status as FollowUpCallStatus)) {
      throw new BadRequestException(FOLLOW_UP_CALL_MESSAGES.INVALID_STATUS);
    }
    const list = await this.repository.list({ branchIds, status });
    return list
      .filter((c) => status || c.status === FOLLOW_UP_CALL_STATUS.PENDING || c.status === FOLLOW_UP_CALL_STATUS.NO_ANSWER)
      .map((c) => toDto(c, now))
      .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime());
  }
}

@Injectable()
export class UpdateFollowUpCallUseCase {
  constructor(@Inject(IFollowUpCallRepositoryToken) private readonly repository: IFollowUpCallRepository) {}

  async execute(
    id: string,
    dto: UpdateFollowUpCallDto,
    actor: { userId: string | null; branchIds: string[] | undefined },
    now = new Date(),
  ): Promise<FollowUpCallResponseDto> {
    const call = await this.repository.findById(id);
    if (!call) throw new NotFoundException(FOLLOW_UP_CALL_MESSAGES.NOT_FOUND);
    if (actor.branchIds && !actor.branchIds.includes(call.branchId)) throw new NotFoundException(FOLLOW_UP_CALL_MESSAGES.NOT_FOUND);
    if (call.status === FOLLOW_UP_CALL_STATUS.DONE || call.status === FOLLOW_UP_CALL_STATUS.SKIPPED) {
      throw new BadRequestException(FOLLOW_UP_CALL_MESSAGES.ALREADY_CLOSED);
    }
    const note = dto.note?.trim() || null;
    if (dto.status !== FOLLOW_UP_CALL_STATUS.NO_ANSWER && !note) throw new BadRequestException(FOLLOW_UP_CALL_MESSAGES.NOTE_REQUIRED);
    await this.repository.update(id, { status: dto.status, outcomeNote: note, calledBy: actor.userId, calledAt: now });
    return toDto({ ...call, status: dto.status, outcomeNote: note, calledBy: actor.userId, calledAt: now }, now);
  }
}
