import { IsString, IsNotEmpty, IsOptional, IsEmail, IsDateString, IsUUID, IsIn, IsBoolean, ValidateIf } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import {
  PATIENT_GENDER,
  type PatientGender,
  STAFF_TITLE,
  type StaffTitle,
} from '../../../../common/constants/workflow.constants';

export class CreateStaffDto {
  @ApiProperty({ example: 'BS. Trần Hữu Nam' })
  @IsString()
  @IsNotEmpty()
  fullName: string;

  @ApiProperty({ example: '1990-01-01' })
  @IsDateString()
  @IsNotEmpty()
  dateOfBirth: string;

  @ApiProperty({ enum: PATIENT_GENDER, example: PATIENT_GENDER.MALE })
  @IsString()
  @IsNotEmpty()
  @IsIn(Object.values(PATIENT_GENDER))
  gender: PatientGender;

  @ApiProperty({ example: '037090123456' })
  @IsString()
  @IsNotEmpty()
  identityNumber: string;

  @ApiProperty({ example: '0988777666' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiProperty({ example: 'namth@daocare.vn', required: false })
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiProperty({ example: 'Hà Nội, Việt Nam', required: false })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ example: 'NV0001' })
  @IsString()
  @IsNotEmpty()
  staffCode: string;

  @ApiProperty({ example: '2026-01-01' })
  @IsDateString()
  @IsNotEmpty()
  joinDate: string;

  @ApiProperty({ enum: STAFF_TITLE, example: STAFF_TITLE.DOCTOR })
  @IsString()
  @IsNotEmpty()
  @IsIn(Object.values(STAFF_TITLE))
  title: StaffTitle;

  @ApiProperty({ example: '8521a944-cf1c-431a-a121-c62438179d2b', required: false })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty({ example: 'Nam TH', required: false })
  @IsOptional()
  @IsString()
  nickname?: string;

  @ApiProperty({ example: 'http://minio/avatars/avatar.png', required: false })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiProperty({ example: 'PGS', required: false })
  @IsOptional()
  @IsString()
  academicTitle?: string;

  @ApiProperty({ example: 'BSCKI', required: false })
  @IsOptional()
  @IsString()
  degree?: string;

  @ApiProperty({ example: 'namth', required: false })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ example: '123456', required: false })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ example: '8521a944-cf1c-431a-a121-c62438179d2b', required: false })
  @IsOptional()
  @IsUUID()
  roleId?: string;

  @ApiProperty({
    required: false,
    description: 'Chi nhánh công tác chính. Nếu có, tạo luôn phân công chính (primary) tại chi nhánh này.',
  })
  @IsOptional()
  @IsUUID()
  branchId?: string;

  @ApiProperty({ required: false, description: 'Chuyên khoa của phân công chính (chỉ dùng cùng branchId)' })
  @IsOptional()
  @IsUUID()
  specialtyId?: string;
}

export class UpdateStaffDto {
  @ApiProperty({ example: 'BS. Trần Hữu Nam - Sửa', required: false })
  @IsOptional()
  @IsString()
  fullName?: string;

  @ApiProperty({ example: '1990-01-01', required: false })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;

  @ApiProperty({ enum: PATIENT_GENDER, example: PATIENT_GENDER.MALE, required: false })
  @IsOptional()
  @IsString()
  @IsIn(Object.values(PATIENT_GENDER))
  gender?: PatientGender;

  @ApiProperty({ example: '037090123456', required: false })
  @IsOptional()
  @IsString()
  identityNumber?: string;

  @ApiProperty({ example: '0988777666', required: false })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiProperty({ example: 'namth@daocare.vn', required: false })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiProperty({ example: 'Hà Nội, Việt Nam', required: false })
  @IsOptional()
  @IsString()
  address?: string;

  @ApiProperty({ enum: STAFF_TITLE, example: STAFF_TITLE.DOCTOR, required: false })
  @IsOptional()
  @IsString()
  @IsIn(Object.values(STAFF_TITLE))
  title?: StaffTitle;

  @ApiProperty({ example: '8521a944-cf1c-431a-a121-c62438179d2b', required: false })
  @IsOptional()
  @IsUUID()
  userId?: string;

  @ApiProperty({ example: 'Nam TH', required: false })
  @IsOptional()
  @IsString()
  nickname?: string;

  @ApiProperty({ example: 'http://minio/avatars/avatar.png', required: false })
  @IsOptional()
  @IsString()
  avatarUrl?: string;

  @ApiProperty({ example: 'PGS', required: false })
  @IsOptional()
  @IsString()
  academicTitle?: string;

  @ApiProperty({ example: 'BSCKI', required: false })
  @IsOptional()
  @IsString()
  degree?: string;

  @ApiProperty({ example: 'namth', required: false })
  @IsOptional()
  @IsString()
  username?: string;

  @ApiProperty({ example: '123456', required: false })
  @IsOptional()
  @IsString()
  password?: string;

  @ApiProperty({ example: '8521a944-cf1c-431a-a121-c62438179d2b', required: false })
  @IsOptional()
  @IsUUID()
  roleId?: string;
}

export class UpdatePracticingCertificateDto {
  @ApiProperty({ example: '12345/BYT-CCHN' })
  @IsString()
  @IsNotEmpty()
  certificateNumber: string;

  @ApiProperty({ example: '2020-05-15' })
  @IsDateString()
  @IsNotEmpty()
  issuedDate: string;

  @ApiProperty({ example: '2030-05-15', required: false })
  @IsOptional()
  @IsDateString()
  expiryDate?: string;

  @ApiProperty({ example: 'Bộ Y Tế' })
  @IsString()
  @IsNotEmpty()
  issuedBy: string;

  @ApiProperty({ example: 'Khám bệnh, chữa bệnh Nội khoa' })
  @IsString()
  @IsNotEmpty()
  scopeOfPractice: string;

  @ApiProperty({ example: 'http://minio/signatures/cchn_nam.png', required: false })
  @IsOptional()
  @IsString()
  signatureScanUrl?: string;
}

export class AssignStaffDto {
  @ApiProperty({ example: 'a0efcb3f-9b58-4834-9544-7d27f77a3108', required: false })
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty({ example: 'b0efcb3f-9b58-4834-9544-7d27f77a3108' })
  @IsUUID()
  @IsNotEmpty()
  branchId: string;

  @ApiProperty({ example: 'c0efcb3f-9b58-4834-9544-7d27f77a3108', required: false })
  @IsOptional()
  @ValidateIf((o, v) => v !== null)
  @IsUUID()
  specialtyId?: string;

  @ApiProperty({ example: 'd0efcb3f-9b58-4834-9544-7d27f77a3108', required: false })
  @IsOptional()
  @ValidateIf((o, v) => v !== null)
  @IsUUID()
  roomId?: string;

  @ApiProperty({ example: true, required: false })
  @IsOptional()
  @IsBoolean()
  isPrimary?: boolean;
}

export class PracticingCertificateResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  staffId: string;

  @ApiProperty()
  certificateNumber: string;

  @ApiProperty()
  issuedDate: Date;

  @ApiProperty()
  expiryDate: Date | null;

  @ApiProperty()
  issuedBy: string;

  @ApiProperty()
  scopeOfPractice: string;

  @ApiProperty()
  signatureScanUrl: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class StaffAssignmentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  staffId: string;

  @ApiProperty()
  branchId: string;

  @ApiProperty()
  specialtyId: string | null;

  @ApiProperty()
  roomId: string | null;

  @ApiProperty()
  isPrimary: boolean;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}

export class StaffResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty()
  dateOfBirth: Date;

  @ApiProperty()
  gender: string;

  @ApiProperty()
  identityNumber: string;

  @ApiProperty()
  phone: string;

  @ApiProperty()
  email: string | null;

  @ApiProperty()
  address: string | null;

  @ApiProperty()
  staffCode: string;

  @ApiProperty()
  joinDate: Date;

  @ApiProperty()
  title: string;

  @ApiProperty()
  isActive: boolean;

  @ApiProperty()
  userId: string | null;

  @ApiProperty({ type: PracticingCertificateResponseDto, required: false })
  certificate: PracticingCertificateResponseDto | null;

  @ApiProperty({ type: [StaffAssignmentResponseDto], required: false })
  assignments: StaffAssignmentResponseDto[];

  @ApiProperty()
  nickname: string | null;

  @ApiProperty()
  avatarUrl: string | null;

  @ApiProperty()
  academicTitle: string | null;

  @ApiProperty()
  degree: string | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}


/** Hồ sơ bác sĩ/nhân sự công khai (khách chưa đăng nhập, cổng bệnh nhân): không lộ CCCD, SĐT, ngày sinh, email, địa chỉ. */
export class PublicStaffResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  fullName: string;

  @ApiProperty({ description: 'Giới tính (để website chọn ảnh minh họa bác sĩ)' })
  gender: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ nullable: true })
  academicTitle: string | null;

  @ApiProperty({ nullable: true })
  degree: string | null;

  @ApiProperty({ nullable: true })
  avatarUrl: string | null;

  @ApiProperty({ type: [StaffAssignmentResponseDto] })
  assignments: StaffAssignmentResponseDto[];
}

export function toPublicStaff(staff: StaffResponseDto): PublicStaffResponseDto {
  return {
    id: staff.id,
    fullName: staff.fullName,
    gender: staff.gender,
    title: staff.title,
    academicTitle: staff.academicTitle,
    degree: staff.degree,
    avatarUrl: staff.avatarUrl,
    assignments: (staff.assignments ?? []).map((a) => ({
      id: a.id,
      staffId: a.staffId,
      branchId: a.branchId,
      specialtyId: a.specialtyId,
      roomId: a.roomId,
      isPrimary: a.isPrimary,
      createdAt: a.createdAt,
      updatedAt: a.updatedAt,
    })),
  };
}
