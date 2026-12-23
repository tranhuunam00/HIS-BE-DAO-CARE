import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { FOLLOW_UP_CALL_STATUS, FOLLOW_UP_CALL_STATUSES } from '../../domain/policies/post-visit.policy';

const RESULT_STATUSES = [FOLLOW_UP_CALL_STATUS.DONE, FOLLOW_UP_CALL_STATUS.NO_ANSWER, FOLLOW_UP_CALL_STATUS.SKIPPED];

export class UpdateFollowUpCallDto {
  @ApiProperty({ enum: RESULT_STATUSES, description: 'DONE: đã gọi; NO_ANSWER: không nghe máy (gọi lại sau); SKIPPED: bỏ qua' })
  @IsIn(RESULT_STATUSES)
  status: string;

  @ApiPropertyOptional({ maxLength: 1000, description: 'Tình trạng người bệnh sau khám / lý do bỏ qua' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

export class FollowUpCallResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() visitId: string;
  @ApiPropertyOptional({ nullable: true }) visitCode: string | null;
  @ApiProperty() patientId: string;
  @ApiPropertyOptional({ nullable: true }) patientName: string | null;
  @ApiPropertyOptional({ nullable: true }) patientPhone: string | null;
  @ApiPropertyOptional({ nullable: true }) doctorName: string | null;
  @ApiPropertyOptional({ nullable: true, description: 'Chẩn đoán chính của lượt khám' }) diagnosis: string | null;
  @ApiProperty({ description: 'Hạn gọi = kết thúc lượt khám + 48 giờ' }) dueAt: Date;
  @ApiProperty({ enum: FOLLOW_UP_CALL_STATUSES }) status: string;
  @ApiPropertyOptional({ nullable: true }) outcomeNote: string | null;
  @ApiPropertyOptional({ nullable: true }) calledAt: Date | null;
  @ApiProperty({ description: 'Đã đến hạn gọi' }) isDue: boolean;
}
