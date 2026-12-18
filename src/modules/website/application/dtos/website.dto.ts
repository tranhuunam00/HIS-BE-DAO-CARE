import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  BRANCH_LIVE_STATUS,
  BRANCH_REGION,
  CONTENT_KIND,
  MAX_MEMBERS_PER_REGISTRATION,
  PARTNER_TYPE,
  REGISTRATION_PAYMENT_METHOD,
  REGISTRATION_STATUS,
  SITE_SETTING_KEY,
  SUPPORT_STATUS,
  SUPPORT_TOPIC,
} from '../../domain/constants/website.constants';
import type {
  ContentBlock,
  ContentStep,
} from '../../domain/entities/website.models';

const CONTENT_KINDS = Object.values(CONTENT_KIND);
const PARTNER_TYPES = Object.values(PARTNER_TYPE);
const REGIONS = Object.values(BRANCH_REGION);
const PAYMENT_METHODS = Object.values(REGISTRATION_PAYMENT_METHOD);
const REGISTRATION_STATUSES = Object.values(REGISTRATION_STATUS);
const SUPPORT_STATUSES = Object.values(SUPPORT_STATUS);
const SUPPORT_TOPICS = Object.values(SUPPORT_TOPIC);
export const SETTING_KEYS = Object.values(SITE_SETTING_KEY);

const LIMIT = {
  CODE: 50,
  NAME: 255,
  SHORT: 120,
  TEXT: 5000,
  LONG_TEXT: 50000,
  LIST: 50,
  PHONE: 20,
} as const;
const MAX_MONEY = 1_000_000_000;
const MAX_CAPACITY = 5000;
const MIN_PRACTICE_YEAR = 1950;
const MAX_PRACTICE_YEAR = 2100;
const MAX_SORT = 10000;
const MAX_READING_MINUTES = 240;
const LATITUDE_LIMIT = 90;
const LONGITUDE_LIMIT = 180;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ───────────────────────── Gói thành viên ─────────────────────────

export class UpsertPackageDto {
  @ApiProperty({ example: 'family' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.CODE)
  code: string;

  @ApiProperty({ example: 'Gia đình đa thế hệ' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.NAME)
  subtitle?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'Linh hoạt' })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  tag?: string | null;

  @ApiPropertyOptional({ nullable: true, example: 'Phổ biến nhất' })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  badge?: string | null;

  @ApiPropertyOptional({
    nullable: true,
    description:
      'Giá năm (VND) cho số thành viên cơ bản. Bỏ trống = chưa công bố giá',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_MONEY)
  priceAmount?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Phụ thu mỗi thành viên vượt số cơ bản (VND/năm)',
  })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(MAX_MONEY)
  extraMemberPrice?: number | null;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MEMBERS_PER_REGISTRATION)
  baseMembers?: number;

  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_MEMBERS_PER_REGISTRATION)
  maxMembers?: number;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST)
  @IsString({ each: true })
  @MaxLength(LIMIT.NAME, { each: true })
  perks?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SORT)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class PackageResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true }) subtitle: string | null;
  @ApiProperty({ nullable: true }) tag: string | null;
  @ApiProperty({ nullable: true }) badge: string | null;
  @ApiProperty({ nullable: true }) priceAmount: number | null;
  @ApiProperty({ nullable: true }) extraMemberPrice: number | null;
  @ApiProperty() baseMembers: number;
  @ApiProperty() maxMembers: number;
  @ApiProperty({ type: [String] }) perks: string[];
  @ApiProperty() isFeatured: boolean;
  @ApiProperty() sortOrder: number;
  @ApiProperty() isActive: boolean;
}

export class UpsertBenefitDto {
  @ApiProperty({ example: 'Tư vấn từ xa (chat / gọi / video)' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  label: string;

  @ApiPropertyOptional({
    description: 'Giá trị theo gói: { [packageId]: "Không giới hạn" }',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  values?: Record<string, string>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SORT)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class BenefitResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() label: string;
  @ApiProperty({ type: Object }) values: Record<string, string>;
  @ApiProperty() sortOrder: number;
  @ApiProperty() isActive: boolean;
}

export class PackageCatalogResponseDto {
  @ApiProperty({ type: [PackageResponseDto] }) packages: PackageResponseDto[];
  @ApiProperty({ type: [BenefitResponseDto] }) benefits: BenefitResponseDto[];
}

// ───────────────────────── Nội dung ─────────────────────────

export class ContentQueryDto {
  @ApiPropertyOptional({ enum: CONTENT_KINDS })
  @IsOptional()
  @IsIn(CONTENT_KINDS)
  kind?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  topic?: string;

  @ApiPropertyOptional({ description: 'true: chỉ nội dung hiện ở Trang chủ' })
  @IsOptional()
  @IsIn(['true', 'false'])
  home?: string;

  @ApiPropertyOptional({ description: 'Tìm theo tiêu đề/tóm tắt' })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  q?: string;
}

export class UpsertContentDto {
  @ApiProperty({ enum: CONTENT_KINDS })
  @IsIn(CONTENT_KINDS)
  kind: string;

  @ApiProperty({
    example: 'tang-huyet-ap-do-tai-nha',
    description: 'Chữ thường, số và gạch nối',
  })
  @IsString()
  @Matches(SLUG_PATTERN, {
    message: 'slug chỉ gồm chữ thường không dấu, số và gạch nối',
  })
  @MaxLength(LIMIT.SHORT)
  slug: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  title: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.TEXT)
  summary?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  topic?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  filterTopic?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  tag?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  months?: string | null;

  @ApiPropertyOptional({ type: [Number] })
  @IsOptional()
  @IsArray()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(12, { each: true })
  monthNumbers?: number[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST)
  @IsString({ each: true })
  bullets?: string[];

  @ApiPropertyOptional({
    description: 'Các bước: [{ title, text?, owner?, duration?, commitment? }]',
    type: [Object],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST)
  @IsObject({ each: true })
  steps?: ContentStep[];

  @ApiPropertyOptional({
    description:
      'Nội dung: chuỗi (đoạn văn), { list: string[] } hoặc { heading }',
    type: [Object],
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST * 4)
  body?: ContentBlock[];

  @ApiPropertyOptional({
    description:
      'Thông tin riêng theo loại nội dung (mã quy trình, chỉ tiêu, căn cứ pháp lý, bảng hoàn tiền…)',
    type: Object,
  })
  @IsOptional()
  @IsObject()
  meta?: Record<string, unknown>;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(MAX_READING_MINUTES)
  readingMinutes?: number | null;

  @ApiPropertyOptional({
    nullable: true,
    description: 'Bác sĩ thẩm định (staff id)',
  })
  @IsOptional()
  @IsUUID()
  reviewerStaffId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isFeatured?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showOnHome?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_SORT)
  sortOrder?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}

export class StaffRefDto {
  @ApiProperty() id: string;
  @ApiProperty() fullName: string;
  @ApiProperty({ nullable: true }) academicTitle: string | null;
  @ApiProperty({ nullable: true }) degree: string | null;
  @ApiProperty({ nullable: true }) avatarUrl: string | null;
  @ApiProperty({ nullable: true }) gender: string | null;
}

export class ContentResponseDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: CONTENT_KINDS }) kind: string;
  @ApiProperty() slug: string;
  @ApiProperty() title: string;
  @ApiProperty({ nullable: true }) summary: string | null;
  @ApiProperty({ nullable: true }) topic: string | null;
  @ApiProperty({ nullable: true }) filterTopic: string | null;
  @ApiProperty({ nullable: true }) tag: string | null;
  @ApiProperty({ nullable: true }) months: string | null;
  @ApiProperty({ type: [Number] }) monthNumbers: number[];
  @ApiProperty({ type: [String] }) bullets: string[];
  @ApiProperty({ type: [Object] }) steps: ContentStep[];
  @ApiProperty({ type: [Object] }) body: ContentBlock[];
  @ApiProperty({ type: Object }) meta: Record<string, unknown>;
  @ApiProperty({ nullable: true }) readingMinutes: number | null;
  @ApiProperty({ nullable: true }) reviewerStaffId: string | null;
  @ApiProperty({ type: StaffRefDto, nullable: true })
  reviewer: StaffRefDto | null;
  @ApiProperty() isFeatured: boolean;
  @ApiProperty() showOnHome: boolean;
  @ApiProperty() sortOrder: number;
  @ApiProperty() isPublished: boolean;
  @ApiProperty() updatedAt: Date;
}

// ───────────────────────── Cơ sở liên kết ─────────────────────────

export class PartnerQueryDto {
  @ApiPropertyOptional({ enum: PARTNER_TYPES })
  @IsOptional()
  @IsIn(PARTNER_TYPES)
  type?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  province?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  q?: string;
}

export class UpsertPartnerDto {
  @ApiProperty({ enum: PARTNER_TYPES })
  @IsIn(PARTNER_TYPES)
  type: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  name: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.NAME)
  organization?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  specialty?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  province?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  district?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.NAME)
  address?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.PHONE)
  phone?: string | null;
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  workingHours?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-LATITUDE_LIMIT)
  @Max(LATITUDE_LIMIT)
  latitude?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-LONGITUDE_LIMIT)
  @Max(LONGITUDE_LIMIT)
  longitude?: number | null;

  @ApiPropertyOptional() @IsOptional() @IsBoolean() acceptsReferral?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() acceptsInsurance?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() open24h?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() homeDelivery?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isActive?: boolean;
}

export class PartnerResponseDto {
  @ApiProperty() id: string;
  @ApiProperty({ enum: PARTNER_TYPES }) type: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true }) organization: string | null;
  @ApiProperty({ nullable: true }) specialty: string | null;
  @ApiProperty({ nullable: true }) province: string | null;
  @ApiProperty({ nullable: true }) district: string | null;
  @ApiProperty({ nullable: true }) address: string | null;
  @ApiProperty({ nullable: true }) phone: string | null;
  @ApiProperty({ nullable: true }) workingHours: string | null;
  @ApiProperty({ nullable: true }) latitude: number | null;
  @ApiProperty({ nullable: true }) longitude: number | null;
  @ApiProperty() acceptsReferral: boolean;
  @ApiProperty() acceptsInsurance: boolean;
  @ApiProperty() open24h: boolean;
  @ApiProperty() homeDelivery: boolean;
  @ApiProperty() isActive: boolean;
}

// ───────────────────────── Cấu hình ─────────────────────────

export class UpdateSettingDto {
  @ApiProperty({ description: 'Giá trị JSON của khóa cấu hình' })
  @IsNotEmpty()
  value: unknown;
}

// ───────────────────────── Đăng ký gói ─────────────────────────

export class CreateRegistrationDto {
  @ApiProperty()
  @IsUUID()
  packageId: string;

  @ApiPropertyOptional({ description: 'Bác sĩ gia đình chọn (staff id)' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ minimum: 1, maximum: MAX_MEMBERS_PER_REGISTRATION })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_MEMBERS_PER_REGISTRATION)
  memberCount: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  fullName: string;

  @ApiProperty({ example: '0912345678' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.PHONE)
  phone: string;

  @ApiPropertyOptional({ enum: PAYMENT_METHODS })
  @IsOptional()
  @IsIn(PAYMENT_METHODS)
  paymentMethod?: string;

  @ApiPropertyOptional({ description: 'ID hộ gia đình nếu đăng ký từ app' })
  @IsOptional()
  @IsUUID()
  householdId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.TEXT)
  note?: string;
}

export class RegistrationQueryDto {
  @ApiPropertyOptional({ enum: REGISTRATION_STATUSES })
  @IsOptional()
  @IsIn(REGISTRATION_STATUSES)
  status?: string;

  @ApiPropertyOptional({ description: 'Tìm theo mã, họ tên, SĐT' })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  q?: string;
}

export class UpdateRegistrationDto {
  @ApiPropertyOptional({ enum: REGISTRATION_STATUSES })
  @IsOptional()
  @IsIn(REGISTRATION_STATUSES)
  status?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  doctorId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  branchId?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.TEXT)
  staffNote?: string | null;
}

export class RegistrationResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() packageId: string;
  @ApiProperty({ nullable: true }) packageName: string | null;
  @ApiProperty({ nullable: true }) doctorId: string | null;
  @ApiProperty({ nullable: true }) doctorName: string | null;
  @ApiProperty({ nullable: true }) branchId: string | null;
  @ApiProperty({ nullable: true }) branchName: string | null;
  @ApiProperty() memberCount: number;
  @ApiProperty() fullName: string;
  @ApiProperty() phone: string;
  @ApiProperty({ nullable: true }) note: string | null;
  @ApiPropertyOptional({ nullable: true }) paymentMethod?: string | null;
  @ApiPropertyOptional({ nullable: true }) householdId?: string | null;
  @ApiProperty({ nullable: true }) quotedAmount: number | null;
  @ApiProperty({ enum: REGISTRATION_STATUSES }) status: string;
  @ApiProperty({ nullable: true }) staffNote: string | null;
  @ApiProperty({ nullable: true }) activatedAt: Date | null;
  @ApiProperty() createdAt: Date;
}

/** Kết quả trả cho người gửi đăng ký (không lộ ghi chú nội bộ). */
export class RegistrationReceiptDto {
  @ApiProperty() code: string;
  @ApiProperty() packageName: string;
  @ApiProperty() memberCount: number;
  @ApiProperty({ nullable: true }) quotedAmount: number | null;
  @ApiPropertyOptional({ nullable: true }) paymentMethod?: string | null;
  @ApiProperty({ enum: REGISTRATION_STATUSES }) status: string;
}

// ───────────────────────── Yêu cầu hỗ trợ ─────────────────────────

export class CreateSupportRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.NAME)
  fullName: string;

  @ApiProperty({ example: '0912345678' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.PHONE)
  phone: string;

  @ApiProperty({ enum: SUPPORT_TOPICS })
  @IsIn(SUPPORT_TOPICS)
  topic: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(LIMIT.TEXT)
  content: string;
}

export class SupportQueryDto {
  @ApiPropertyOptional({ enum: SUPPORT_STATUSES })
  @IsOptional()
  @IsIn(SUPPORT_STATUSES)
  status?: string;

  @ApiPropertyOptional({ enum: SUPPORT_TOPICS })
  @IsOptional()
  @IsIn(SUPPORT_TOPICS)
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.SHORT)
  q?: string;
}

export class UpdateSupportRequestDto {
  @ApiPropertyOptional({ enum: SUPPORT_STATUSES })
  @IsOptional()
  @IsIn(SUPPORT_STATUSES)
  status?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.TEXT)
  staffNote?: string | null;
}

export class SupportResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() fullName: string;
  @ApiProperty() phone: string;
  @ApiProperty({ enum: SUPPORT_TOPICS }) topic: string;
  @ApiProperty() content: string;
  @ApiProperty({ enum: SUPPORT_STATUSES }) status: string;
  @ApiProperty({ nullable: true }) staffNote: string | null;
  @ApiProperty({ nullable: true }) resolvedAt: Date | null;
  @ApiProperty() createdAt: Date;
}

export class SupportReceiptDto {
  @ApiProperty() code: string;
  @ApiProperty({ enum: SUPPORT_STATUSES }) status: string;
}

// ───────────────────────── Hồ sơ công khai ─────────────────────────

export class UpsertStaffProfileDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.TEXT)
  bio?: string | null;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST)
  @IsString({ each: true })
  languages?: string[];

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(LIMIT.LIST)
  @IsString({ each: true })
  expertise?: string[];

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(MIN_PRACTICE_YEAR)
  @Max(MAX_PRACTICE_YEAR)
  practiceSinceYear?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(MAX_CAPACITY)
  familyCapacity?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isAcceptingFamilies?: boolean;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() isListed?: boolean;

  @ApiPropertyOptional({ nullable: true, minimum: 0, maximum: 100 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  fiveStarRate?: number | null;
}

export class StaffProfileResponseDto {
  @ApiProperty() staffId: string;
  @ApiProperty({ nullable: true }) bio: string | null;
  @ApiProperty({ type: [String] }) languages: string[];
  @ApiProperty({ type: [String] }) expertise: string[];
  @ApiProperty({ nullable: true }) practiceSinceYear: number | null;
  @ApiProperty({ nullable: true }) familyCapacity: number | null;
  @ApiProperty() isAcceptingFamilies: boolean;
  @ApiProperty() isListed: boolean;
  @ApiPropertyOptional({ nullable: true }) fiveStarRate?: number | null;
}

export class UpsertBranchProfileDto {
  @ApiPropertyOptional({ enum: REGIONS, nullable: true })
  @IsOptional()
  @IsIn([...REGIONS, null])
  region?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(LIMIT.NAME)
  serviceArea?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-LATITUDE_LIMIT)
  @Max(LATITUDE_LIMIT)
  latitude?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsNumber()
  @Min(-LONGITUDE_LIMIT)
  @Max(LONGITUDE_LIMIT)
  longitude?: number | null;
}

export class BranchProfileResponseDto {
  @ApiProperty() branchId: string;
  @ApiProperty({ enum: REGIONS, nullable: true }) region: string | null;
  @ApiProperty({ nullable: true }) serviceArea: string | null;
  @ApiProperty({ nullable: true }) latitude: number | null;
  @ApiProperty({ nullable: true }) longitude: number | null;
}

// ───────────────────────── Danh bạ công khai ─────────────────────────

export class ScheduleDayDto {
  @ApiProperty({ example: 'Monday' }) dayOfWeek: string;
  @ApiProperty({
    type: [Object],
    description: '[{ shiftName, startTime, endTime, branchName }]',
  })
  shifts: Array<{
    shiftName: string;
    startTime: string;
    endTime: string;
    branchName: string | null;
  }>;
}

export class PublicDoctorDto {
  @ApiProperty() id: string;
  @ApiProperty() fullName: string;
  @ApiProperty({ nullable: true }) academicTitle: string | null;
  @ApiProperty({ nullable: true }) degree: string | null;
  @ApiProperty({ nullable: true }) avatarUrl: string | null;
  @ApiProperty({ nullable: true }) gender: string | null;
  @ApiProperty() title: string;
  @ApiProperty({ type: [Object] }) assignments: Array<{
    branchId: string;
    branchName: string | null;
    specialtyId: string | null;
    specialtyName: string | null;
    isPrimary: boolean;
  }>;
  @ApiProperty({ nullable: true }) bio: string | null;
  @ApiProperty({ type: [String] }) languages: string[];
  @ApiProperty({ type: [String] }) expertise: string[];
  @ApiProperty({
    nullable: true,
    description: 'Trình độ chuyên khoa: CKI | CKII | BSNT',
  })
  specialtyLevel: string | null;
  @ApiProperty({ nullable: true }) specialtyGroup: string | null;
  @ApiProperty({ type: [String], description: 'Chuyên khoa sâu (tối đa 3)' })
  focusAreas: string[];
  @ApiProperty({ nullable: true }) yearsOfExperience: number | null;
  @ApiProperty() activeHouseholds: number;
  @ApiProperty({ nullable: true }) familyCapacity: number | null;
  @ApiProperty() acceptingFamilies: boolean;
  @ApiProperty({
    nullable: true,
    description: '% bệnh nhân có từ 2 lượt khám hoàn tất trở lên',
  })
  retentionPercent: number | null;
  @ApiPropertyOptional({ nullable: true, description: 'Tỷ lệ đánh giá 5 sao (%)' })
  fiveStarRate: number | null;
  @ApiProperty() completedVisits: number;
  @ApiProperty({ type: [ScheduleDayDto] }) weeklySchedule: ScheduleDayDto[];
}

export class PublicBranchDto {
  @ApiProperty() id: string;
  @ApiProperty() code: string;
  @ApiProperty() name: string;
  @ApiProperty({ nullable: true }) hotline: string | null;
  @ApiProperty({ nullable: true }) email: string | null;
  @ApiProperty({ nullable: true }) province: string | null;
  @ApiProperty({ nullable: true }) district: string | null;
  @ApiProperty({ nullable: true }) addressDetail: string | null;
  @ApiProperty({ nullable: true }) googleMapUrl: string | null;
  @ApiProperty({ type: [String], nullable: true }) workingDays: string[] | null;
  @ApiProperty() openTime: string;
  @ApiProperty() closeTime: string;
  @ApiProperty({ enum: REGIONS, nullable: true }) region: string | null;
  @ApiProperty({ nullable: true }) serviceArea: string | null;
  @ApiProperty({ nullable: true }) latitude: number | null;
  @ApiProperty({ nullable: true }) longitude: number | null;
  @ApiProperty() doctorCount: number;
  @ApiProperty({ description: 'Số khung giờ còn nhận đặt hôm nay' })
  freeSlotsToday: number;
  @ApiProperty() waitingCount: number;
  @ApiProperty({ enum: Object.values(BRANCH_LIVE_STATUS) }) liveStatus: string;
  @ApiProperty() estimatedWaitMinutes: number;
}

export class WebsiteStatsDto {
  @ApiProperty() branches: number;
  @ApiProperty() provinces: number;
  @ApiProperty() doctors: number;
  @ApiProperty() households: number;
  @ApiProperty() partners: number;
  @ApiProperty({ nullable: true, example: '07:00' }) earliestOpen:
    | string
    | null;
  @ApiProperty({ nullable: true, example: '21:00' }) latestClose: string | null;
}
