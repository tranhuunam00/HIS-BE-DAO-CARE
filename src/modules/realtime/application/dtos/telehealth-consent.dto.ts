import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsBoolean, IsInt, IsOptional, IsString, IsUUID, Matches, MaxLength, Min } from 'class-validator';

export class TelehealthConditionDto {
  @ApiProperty() id: string;
  @ApiProperty({ example: 'I10' }) code: string;
  @ApiProperty({ example: 'Tăng huyết áp' }) name: string;
  @ApiPropertyOptional({ nullable: true }) groupName: string | null;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiProperty() isActive: boolean;
  @ApiProperty() sortOrder: number;
}

export class TelehealthTermsDto {
  @ApiProperty({ example: '2026-12' }) version: string;
  @ApiProperty({ type: [String] }) terms: string[];
  @ApiProperty({ type: [TelehealthConditionDto] }) conditions: TelehealthConditionDto[];
}

export class UpsertTelehealthConditionDto {
  @ApiProperty({ example: 'I10' })
  @IsString()
  @Matches(/^[A-Z0-9.]{1,20}$/, { message: 'Mã chỉ gồm chữ in hoa, số, dấu chấm (tối đa 20 ký tự)' })
  code: string;

  @ApiProperty({ example: 'Tăng huyết áp' })
  @IsString()
  @MaxLength(255)
  name: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  groupName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  sortOrder?: number;
}

export class CreateTelehealthConsentDto {
  @ApiProperty()
  @IsUUID('4')
  patientId: string;

  @ApiProperty({ example: 'I10', description: 'Mã bệnh trong danh mục khám từ xa' })
  @IsString()
  @MaxLength(20)
  conditionCode: string;

  @ApiPropertyOptional({ description: 'Triệu chứng / điều muốn hỏi bác sĩ' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  symptomNote?: string;

  @ApiProperty({ description: 'Phải là true' })
  @IsBoolean()
  @Equals(true)
  agreed: boolean;
}

export class TelehealthConsentDto {
  @ApiProperty() id: string;
  @ApiProperty() patientId: string;
  @ApiProperty() conditionCode: string;
  @ApiProperty() conditionName: string;
  @ApiPropertyOptional({ nullable: true }) symptomNote: string | null;
  @ApiProperty() termsVersion: string;
  @ApiProperty() createdAt: Date;
}

export class TelehealthConsentStatusDto {
  @ApiProperty({ description: 'Có đồng ý còn hiệu lực (≤ 24 giờ, đúng phiên bản điều khoản)' })
  valid: boolean;
  @ApiPropertyOptional({ type: TelehealthConsentDto, nullable: true })
  consent: TelehealthConsentDto | null;
}
