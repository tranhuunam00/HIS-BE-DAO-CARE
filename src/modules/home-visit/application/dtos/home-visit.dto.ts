import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { CARE_PLAN_LIMITS, HOME_SERVICE_TYPES, HOME_VISIT_STATUSES } from '../../domain/home-visit.constants';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export class CreateHomeVisitDto {
  @ApiProperty() @IsUUID('4') patientId: string;
  @ApiProperty() @IsUUID('4') branchId: string;
  @ApiProperty({ enum: HOME_SERVICE_TYPES }) @IsIn(HOME_SERVICE_TYPES) serviceType: string;
  @ApiProperty({ example: '12 Nguyễn Trãi, Thanh Xuân, Hà Nội' }) @IsString() @MinLength(5) @MaxLength(500) address: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[0-9+ ]{8,20}$/) contactPhone?: string;
  @ApiPropertyOptional({ example: '2026-12-28' }) @IsOptional() @Matches(DATE_RE) preferredDate?: string;
  @ApiPropertyOptional({ example: '09:00' }) @IsOptional() @Matches(TIME_RE) preferredTime?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) symptoms?: string;
  @ApiPropertyOptional({ type: [String], description: 'Mã dấu hiệu cấp cứu người bệnh đã chọn' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  redFlags?: string[];
}

export class AssignHomeVisitDto {
  @ApiProperty({ description: 'Người phụ trách chuyến đi' }) @IsUUID('4') leadStaffId: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUUID('4', { each: true }) teamStaffIds?: string[];
  @ApiProperty({ example: '2026-12-28' }) @Matches(DATE_RE) scheduledDate: string;
  @ApiProperty({ example: '09:00' }) @Matches(TIME_RE) scheduledTime: string;
}

export class UpdateHomeVisitStatusDto {
  @ApiProperty({ enum: HOME_VISIT_STATUSES }) @IsIn(HOME_VISIT_STATUSES) status: string;
  @ApiPropertyOptional({ description: 'Kết quả (hoàn tất) / lý do (hủy)' }) @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class CancelHomeVisitDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(1000) reason: string;
}

export class ToggleChecklistDto {
  @ApiProperty() @IsBoolean() done: boolean;
}

export class CreateCarePlanDto {
  @ApiProperty() @IsUUID('4') patientId: string;
  @ApiProperty() @IsUUID('4') branchId: string;
  @ApiProperty({ enum: HOME_SERVICE_TYPES }) @IsIn(HOME_SERVICE_TYPES) serviceType: string;
  @ApiProperty({ example: 'Thay băng vết mổ 10 buổi' }) @IsString() @MinLength(3) @MaxLength(255) title: string;
  @ApiProperty() @IsInt() @Min(1) @Max(CARE_PLAN_LIMITS.MAX_SESSIONS) totalSessions: number;
  @ApiProperty() @IsInt() @Min(1) @Max(CARE_PLAN_LIMITS.MAX_INTERVAL_DAYS) intervalDays: number;
  @ApiProperty({ example: '2026-12-28' }) @Matches(DATE_RE) startDate: string;
  @ApiProperty({ example: '09:00' }) @Matches(TIME_RE) startTime: string;
  @ApiProperty() @IsString() @MinLength(5) @MaxLength(500) address: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[0-9+ ]{8,20}$/) contactPhone?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID('4') leadStaffId?: string;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(10) @IsUUID('4', { each: true }) teamStaffIds?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(2000) note?: string;
}

export class ChecklistItemDto {
  @ApiProperty() title: string;
  @ApiProperty() done: boolean;
  @ApiPropertyOptional({ nullable: true }) doneAt: string | null;
  @ApiPropertyOptional({ nullable: true }) doneBy: string | null;
}

export class HomeVisitResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() patientId: string;
  @ApiPropertyOptional({ nullable: true }) patientName?: string | null;
  @ApiPropertyOptional({ nullable: true }) patientPhone?: string | null;
  @ApiProperty() branchId: string;
  @ApiPropertyOptional({ nullable: true }) branchName?: string | null;
  @ApiProperty({ enum: HOME_SERVICE_TYPES }) serviceType: string;
  @ApiProperty() serviceLabel: string;
  @ApiProperty({ enum: HOME_VISIT_STATUSES }) status: string;
  @ApiProperty() address: string;
  @ApiPropertyOptional({ nullable: true }) contactPhone: string | null;
  @ApiPropertyOptional({ nullable: true }) preferredDate: string | null;
  @ApiPropertyOptional({ nullable: true }) preferredTime: string | null;
  @ApiPropertyOptional({ nullable: true }) scheduledDate: string | null;
  @ApiPropertyOptional({ nullable: true }) scheduledTime: string | null;
  @ApiPropertyOptional({ nullable: true }) symptoms: string | null;
  @ApiProperty({ type: [String] }) redFlags: string[];
  @ApiPropertyOptional({ nullable: true }) leadStaffId: string | null;
  @ApiPropertyOptional({ nullable: true }) leadStaffName?: string | null;
  @ApiProperty({ type: [String] }) teamStaffIds: string[];
  @ApiPropertyOptional({ type: [String] }) teamStaffNames?: string[];
  @ApiProperty({ type: [ChecklistItemDto] }) checklist: ChecklistItemDto[];
  @ApiPropertyOptional({ nullable: true }) carePlanId: string | null;
  @ApiPropertyOptional({ nullable: true }) sessionNo: number | null;
  @ApiPropertyOptional({ nullable: true }) departedAt: Date | null;
  @ApiPropertyOptional({ nullable: true }) arrivedAt: Date | null;
  @ApiPropertyOptional({ nullable: true }) completedAt: Date | null;
  @ApiPropertyOptional({ nullable: true }) resultNote: string | null;
  @ApiPropertyOptional({ nullable: true }) cancelReason: string | null;
  @ApiProperty() createdAt: Date;
}

export class CreateHomeVisitResultDto {
  @ApiProperty({ description: 'true = có dấu hiệu cấp cứu, không xếp lịch, hướng dẫn gọi 115' }) emergency: boolean;
  @ApiPropertyOptional({ nullable: true }) message: string | null;
  @ApiProperty() emergencyPhone: string;
  @ApiProperty({ type: HomeVisitResponseDto }) request: HomeVisitResponseDto;
}

export class HomeVisitOptionsDto {
  @ApiProperty({ type: [Object], description: '{ code, label, sop }' }) services: Array<{ code: string; label: string; sop: string }>;
  @ApiProperty({ type: [Object], description: '{ code, label }' }) redFlags: Array<{ code: string; label: string }>;
  @ApiProperty() emergencyPhone: string;
}

export class CarePlanResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() patientId: string;
  @ApiProperty() branchId: string;
  @ApiProperty() serviceType: string;
  @ApiProperty() title: string;
  @ApiProperty() totalSessions: number;
  @ApiProperty() intervalDays: number;
  @ApiProperty() startDate: string;
  @ApiProperty() status: string;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiProperty() createdAt: Date;
  @ApiPropertyOptional({ type: [HomeVisitResponseDto] }) sessions?: HomeVisitResponseDto[];
}
