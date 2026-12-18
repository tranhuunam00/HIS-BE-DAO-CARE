import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ALERT_STATUS,
  HOUSEHOLD_ACCESS,
  HOUSEHOLD_RELATION,
  INTAKE_SLOT,
  REFERRAL_PRIORITY,
  REFERRAL_STATUS,
  SCREENING_LEVEL,
  VITAL_SOURCE,
  VITAL_TYPE,
} from '../../domain/constants/care.constants';

const RELATIONS = Object.values(HOUSEHOLD_RELATION);
const ACCESSES = Object.values(HOUSEHOLD_ACCESS);
const VITAL_TYPES = Object.values(VITAL_TYPE);
const SOURCES = Object.values(VITAL_SOURCE);

export class CreateHouseholdDto {
  @ApiProperty({ description: 'Hồ sơ chủ hộ' })
  @IsUUID()
  ownerPatientId: string;

  @ApiPropertyOptional({ example: 'HỘ NGUYỄN MINH AN' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiPropertyOptional({ description: 'BSGĐ phụ trách' })
  @IsOptional()
  @IsUUID()
  primaryDoctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  environmentNote?: string;
}

export class UpdateHouseholdDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  name?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string | null;
  @ApiPropertyOptional({ description: 'BSGĐ phụ trách' })
  @IsOptional()
  @IsUUID()
  primaryDoctorId?: string | null;
  @ApiPropertyOptional({ description: 'Điều dưỡng phụ trách' })
  @IsOptional()
  @IsUUID()
  primaryNurseId?: string | null;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  environmentNote?: string | null;
}

export class AddMemberDto {
  @ApiPropertyOptional({
    description: 'Hồ sơ người bệnh (bỏ trống nếu là người thân không có hồ sơ)',
  })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiPropertyOptional({ example: 'Chồng (đã mất)' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  displayName?: string;

  @ApiProperty({ enum: RELATIONS })
  @IsIn(RELATIONS)
  relation: (typeof RELATIONS)[number];

  @ApiPropertyOptional({ enum: ACCESSES })
  @IsOptional()
  @IsIn(ACCESSES)
  access?: (typeof ACCESSES)[number];

  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDeceased?: boolean;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class UpdateMemberDto {
  @ApiPropertyOptional({ enum: RELATIONS })
  @IsOptional()
  @IsIn(RELATIONS)
  relation?: (typeof RELATIONS)[number];
  @ApiPropertyOptional({ enum: ACCESSES })
  @IsOptional()
  @IsIn(ACCESSES)
  access?: (typeof ACCESSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(255) note?:
    | string
    | null;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isDeceased?: boolean;
  @ApiPropertyOptional({ description: 'Ngưỡng HA tâm thu cá nhân (nhân viên)' })
  @IsOptional()
  @IsInt()
  @Min(80)
  @Max(250)
  bpThresholdSys?: number | null;
  @ApiPropertyOptional({
    description: 'Ngưỡng HA tâm trương cá nhân (nhân viên)',
  })
  @IsOptional()
  @IsInt()
  @Min(40)
  @Max(150)
  bpThresholdDia?: number | null;
  @ApiPropertyOptional({ description: 'Ngưỡng đường huyết mmol/L (nhân viên)' })
  @IsOptional()
  @IsNumber()
  @Min(3)
  @Max(40)
  glucoseThreshold?: number | null;
  @ApiPropertyOptional({
    description: 'Ngày ra viện (nhân viên)',
    example: '2026-12-12',
  })
  @IsOptional()
  @IsDateString()
  dischargedAt?: string | null;
}

export class RecordVitalDto {
  @ApiProperty({ enum: VITAL_TYPES })
  @IsIn(VITAL_TYPES)
  type: (typeof VITAL_TYPES)[number];

  @ApiPropertyOptional({ example: 135 })
  @IsOptional()
  @IsInt()
  @Min(40)
  @Max(300)
  systolic?: number;
  @ApiPropertyOptional({ example: 85 })
  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(200)
  diastolic?: number;
  @ApiPropertyOptional({
    description: 'Đường huyết / mạch / SpO2 / cân nặng',
    example: 6.4,
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(500)
  value?: number;
  @ApiPropertyOptional() @IsOptional() @IsDateString() measuredAt?: string;
  @ApiPropertyOptional({ enum: SOURCES })
  @IsOptional()
  @IsIn(SOURCES)
  source?: (typeof SOURCES)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class VitalQueryDto {
  @ApiPropertyOptional({ enum: VITAL_TYPES })
  @IsOptional()
  @IsIn(VITAL_TYPES)
  type?: (typeof VITAL_TYPES)[number];
  @ApiPropertyOptional({ example: 30 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;
}

const ALERT_STATUSES = Object.values(ALERT_STATUS);
export class UpdateAlertDto {
  @ApiProperty({ enum: ALERT_STATUSES })
  @IsIn(ALERT_STATUSES)
  status: (typeof ALERT_STATUSES)[number];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ReferralAttachmentDto {
  @ApiProperty({ example: 'Mỡ máu, HbA1c' })
  @IsString()
  @MaxLength(200)
  label: string;
  @ApiPropertyOptional({ example: '2026-12-10' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  date?: string;
  @ApiPropertyOptional({ example: 'PDF' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  kind?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) url?: string;
}

const PRIORITIES = Object.values(REFERRAL_PRIORITY);
export class CreateReferralDto {
  @ApiProperty() @IsUUID() patientId: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() visitId?: string;
  @ApiProperty({ example: 'Tim mạch' })
  @IsString()
  @MaxLength(120)
  specialty: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() partnerFacilityId?: string;
  @ApiProperty({ example: 'Bệnh viện Tim Hà Nội' })
  @IsString()
  @MaxLength(200)
  partnerName: string;
  @ApiPropertyOptional({ enum: PRIORITIES })
  @IsOptional()
  @IsIn(PRIORITIES)
  priority?: (typeof PRIORITIES)[number];
  @ApiProperty() @IsString() @MaxLength(2000) reason: string;
  @ApiPropertyOptional({ type: [String], example: ['I10', 'E78.5'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  diagnosisCodes?: string[];
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  currentMedications?: string;
  @ApiPropertyOptional({ type: [ReferralAttachmentDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => ReferralAttachmentDto)
  attachments?: ReferralAttachmentDto[];
}

const REF_STATUSES = Object.values(REFERRAL_STATUS);
export class ReferralQueryDto {
  @ApiPropertyOptional({ enum: REF_STATUSES })
  @IsOptional()
  @IsIn(REF_STATUSES)
  status?: (typeof REF_STATUSES)[number];
  @ApiPropertyOptional() @IsOptional() @IsUUID() patientId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}

export class ReviewReferralDto {
  @ApiPropertyOptional({ description: 'Ghi chú cập nhật phác đồ' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}

export class PatientCounterUploadDto {
  @ApiProperty({ description: 'URL file từ POST /upload' })
  @IsString()
  @MaxLength(500)
  attachmentUrl: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class PartnerOtpDto {
  @ApiProperty({ example: '482913' }) @IsString() @MaxLength(10) otp: string;
}

export class PartnerCounterDto extends PartnerOtpDto {
  @ApiProperty() @IsString() @MaxLength(2000) diagnosis: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  treatment?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  recommendation?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  attachmentUrl?: string;
}

export class AddVaccinationDto {
  @ApiProperty({ example: 'FLU' })
  @IsString()
  @MaxLength(50)
  vaccineCode: string;
  @ApiProperty({ example: 'Cúm mùa' })
  @IsString()
  @MaxLength(200)
  vaccineName: string;
  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10)
  doseNo?: number;
  @ApiProperty({ example: '2026-10-01' })
  @IsDateString()
  administeredAt: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  place?: string;
}

const LEVELS = Object.values(SCREENING_LEVEL);
export class AddScreeningDto {
  @ApiProperty({ example: 'findrisc' })
  @IsString()
  @MaxLength(50)
  toolId: string;
  @ApiProperty({ example: 'Nguy cơ đái tháo đường típ 2' })
  @IsString()
  @MaxLength(200)
  toolName: string;
  @ApiPropertyOptional() @IsOptional() @IsNumber() score?: number;
  @ApiProperty({ enum: LEVELS }) @IsIn(LEVELS) level: (typeof LEVELS)[number];
  @ApiProperty() @IsString() @MaxLength(500) summary: string;
  @ApiPropertyOptional() @IsOptional() @IsObject() answers?: Record<
    string,
    unknown
  >;
}

const SLOTS = Object.values(INTAKE_SLOT);
export class IntakeQueryDto {
  @ApiProperty({ example: '2026-12-01' }) @IsDateString() from: string;
  @ApiProperty({ example: '2026-12-14' }) @IsDateString() to: string;
}

export class ToggleIntakeDto {
  @ApiProperty({ example: 'Amlodipin 5mg' })
  @IsString()
  @MaxLength(255)
  medicationName: string;
  @ApiProperty({ example: '2026-12-14' }) @IsDateString() doseDate: string;
  @ApiProperty({ enum: SLOTS }) @IsIn(SLOTS) slot: (typeof SLOTS)[number];
  @ApiProperty() @IsBoolean() taken: boolean;
}

export class PanelQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
}
