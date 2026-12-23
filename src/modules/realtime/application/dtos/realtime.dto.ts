import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class OpenConversationDto {
  @IsUUID('4')
  patientId: string;

  @IsOptional()
  @IsUUID('4')
  householdId?: string;

  @IsOptional()
  @IsUUID('4')
  branchId?: string;

  /** Bác sĩ / điều dưỡng nhận tin; bỏ trống = điều phối chung */
  @IsOptional()
  @IsUUID()
  assignedStaffId?: string;

  /** Nhân viên mở hội thoại điều phối chung thay vì hội thoại riêng của mình */
  @IsOptional()
  @IsBoolean()
  shared?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(4000)
  content: string;

  @IsOptional()
  @IsIn(['TEXT', 'IMAGE', 'FILE', 'CALL_LOG'])
  kind?: 'TEXT' | 'IMAGE' | 'FILE' | 'CALL_LOG';

  /** URL tệp đã tải lên qua POST /upload (ảnh, PDF, kết quả XN...) */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(1000, { each: true })
  attachments?: string[];
}

export class CreateTelehealthSessionDto {
  @IsUUID('4')
  patientId: string;

  @IsOptional()
  @IsUUID('4')
  appointmentId?: string;

  @IsOptional()
  @IsUUID('4')
  doctorId?: string;
}

export class EndTelehealthSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  callSummary?: string;
}

export class RegisterPushTokenDto {
  @IsIn(['ANDROID', 'IOS', 'WEB'])
  platform: 'ANDROID' | 'IOS' | 'WEB';

  @IsString()
  @MinLength(8)
  @MaxLength(2000)
  token: string;
}

export class SubmitConsultationRatingDto {
  @IsUUID('4')
  patientId: string;

  @IsOptional()
  @IsUUID('4')
  doctorId?: string;

  @IsOptional()
  @IsUUID('4')
  appointmentId?: string;

  @IsOptional()
  @IsUUID('4')
  telehealthSessionId?: string;

  @IsOptional()
  @IsUUID('4')
  visitId?: string;

  @IsInt()
  @Min(1)
  @Max(5)
  rating: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}
