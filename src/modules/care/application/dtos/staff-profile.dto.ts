import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ACADEMIC_TITLES,
  DEGREES,
  FOCUS_AREAS,
  MAX_FOCUS_AREAS,
  PROFILE_REQUEST_STATUS,
  REVIEWED_SECTIONS,
  SPECIALTY_GROUPS,
  SPECIALTY_LEVELS,
} from '../../domain/constants/staff-profile.constants';

const MAX_BIO = 2000;
const MAX_LIST = 10;
const PHONE_PATTERN = /^0\d{9,10}$/;
const MIN_PRACTICE_YEAR = 1950;
const MAX_YEAR = 2100;

export class WorkplaceDto {
  @ApiProperty({ example: 'Bệnh viện Bạch Mai' })
  @IsString()
  @MaxLength(200)
  name: string;

  @ApiPropertyOptional({ example: 'Bác sĩ khám ngoài giờ' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  role?: string | null;

  @ApiPropertyOptional({ example: 'T7, CN 08:00–12:00' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  schedule?: string | null;
}

/** Mục tự cập nhật ngay: liên hệ công việc, ảnh đại diện, giới thiệu, nơi làm việc khác. */
export class UpdateMyProfileDto {
  @ApiPropertyOptional({ example: '0912345678' })
  @IsOptional()
  @Matches(PHONE_PATTERN, { message: 'Số điện thoại không hợp lệ' })
  phone?: string;

  @ApiPropertyOptional({ example: 'bs.ha@dcare.vn' })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsEmail({}, { message: 'Email không hợp lệ' })
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(255)
  address?: string | null;

  @ApiPropertyOptional({ description: 'Tên thường gọi' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nickname?: string | null;

  @ApiPropertyOptional({ description: 'URL ảnh đại diện (từ POST /upload)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string | null;

  @ApiPropertyOptional({
    description: 'Giới thiệu / tiểu sử hiển thị trên website',
  })
  @IsOptional()
  @IsString()
  @MaxLength(MAX_BIO)
  bio?: string | null;

  @ApiPropertyOptional({ example: ['Tiếng Việt', 'Tiếng Anh'] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LIST)
  @IsString({ each: true })
  @MaxLength(50, { each: true })
  languages?: string[];

  @ApiPropertyOptional({
    description: 'Thế mạnh chuyên môn',
    example: ['Tăng huyết áp'],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LIST)
  @IsString({ each: true })
  @MaxLength(80, { each: true })
  expertise?: string[];

  @ApiPropertyOptional({ example: 2012 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(MIN_PRACTICE_YEAR)
  @Max(MAX_YEAR)
  practiceSinceYear?: number | null;

  @ApiPropertyOptional({ description: 'Còn nhận hộ gia đình mới' })
  @IsOptional()
  @IsBoolean()
  isAcceptingFamilies?: boolean;

  @ApiPropertyOptional({
    type: [WorkplaceDto],
    description: 'Nơi làm việc khác (kiêm nhiệm, ngoài giờ)',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LIST)
  @ValidateNested({ each: true })
  @Type(() => WorkplaceDto)
  otherWorkplaces?: WorkplaceDto[];
}

export class AcademicChangeDto {
  @ApiPropertyOptional({ enum: ACADEMIC_TITLES })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsIn(ACADEMIC_TITLES)
  academicTitle: string | null = null;

  @ApiPropertyOptional({ enum: DEGREES })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsIn(DEGREES)
  degree: string | null = null;

  @ApiPropertyOptional({ enum: SPECIALTY_LEVELS })
  @IsOptional()
  @ValidateIf((_, v) => v !== null && v !== '')
  @IsIn(SPECIALTY_LEVELS)
  specialtyLevel: string | null = null;

  @ApiPropertyOptional({ example: 'Đại học Y Hà Nội' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  trainingInstitution: string | null = null;

  @ApiPropertyOptional({ example: 2010 })
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(MIN_PRACTICE_YEAR)
  @Max(MAX_YEAR)
  graduationYear: number | null = null;

  @ApiPropertyOptional({
    description: 'Bản scan văn bằng (URL)',
    type: [String],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_LIST)
  @IsString({ each: true })
  documentUrls?: string[];
}

export class SpecialtyChangeDto {
  @ApiProperty({ enum: SPECIALTY_GROUPS })
  @IsIn(SPECIALTY_GROUPS)
  specialtyGroup: string;

  @ApiProperty({ enum: FOCUS_AREAS, isArray: true, maxItems: MAX_FOCUS_AREAS })
  @IsArray()
  @ArrayMaxSize(MAX_FOCUS_AREAS)
  @IsIn(FOCUS_AREAS, { each: true })
  focusAreas: string[];
}

export class LicenseChangeDto {
  @ApiProperty({ example: '012345/HNO-GPHN' })
  @IsString()
  @MaxLength(50)
  certificateNumber: string;

  @ApiProperty({ example: '2024-06-12' })
  @IsDateString()
  issuedDate: string;

  @ApiProperty({ example: 'Sở Y tế Hà Nội' })
  @IsString()
  @MaxLength(200)
  issuedBy: string;

  @ApiProperty({ example: 'Khám bệnh, chữa bệnh đa khoa' })
  @IsString()
  @MaxLength(500)
  scopeOfPractice: string;

  @ApiPropertyOptional({ description: 'Bản scan giấy phép (URL)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  documentUrl?: string | null;
}

export class SubmitProfileChangeDto {
  @ApiProperty({ enum: REVIEWED_SECTIONS })
  @IsIn(REVIEWED_SECTIONS)
  section: (typeof REVIEWED_SECTIONS)[number];

  @ApiPropertyOptional({ type: AcademicChangeDto })
  @ValidateIf((o: SubmitProfileChangeDto) => o.section === 'ACADEMIC')
  @ValidateNested()
  @Type(() => AcademicChangeDto)
  academic?: AcademicChangeDto;

  @ApiPropertyOptional({ type: SpecialtyChangeDto })
  @ValidateIf((o: SubmitProfileChangeDto) => o.section === 'SPECIALTY')
  @ValidateNested()
  @Type(() => SpecialtyChangeDto)
  specialty?: SpecialtyChangeDto;

  @ApiPropertyOptional({ type: LicenseChangeDto })
  @ValidateIf((o: SubmitProfileChangeDto) => o.section === 'LICENSE')
  @ValidateNested()
  @Type(() => LicenseChangeDto)
  license?: LicenseChangeDto;
}

export class ProfileChangeQueryDto {
  @ApiPropertyOptional({ enum: Object.values(PROFILE_REQUEST_STATUS) })
  @IsOptional()
  @IsIn(Object.values(PROFILE_REQUEST_STATUS))
  status?: (typeof PROFILE_REQUEST_STATUS)[keyof typeof PROFILE_REQUEST_STATUS];
}

export class ReviewProfileChangeDto {
  @ApiProperty({ description: 'true = duyệt, false = từ chối' })
  @IsBoolean()
  approve: boolean;

  @ApiPropertyOptional({ example: 'Đã đối chiếu bản gốc' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;
}
