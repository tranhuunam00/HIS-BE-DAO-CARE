import {
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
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

  @IsOptional()
  @IsUUID('4')
  assignedStaffId?: string;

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
  @IsIn(['TEXT', 'IMAGE', 'CALL_LOG'])
  kind?: 'TEXT' | 'IMAGE' | 'CALL_LOG';

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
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
