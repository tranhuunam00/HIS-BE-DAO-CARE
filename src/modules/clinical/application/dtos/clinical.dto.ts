import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  ALLERGEN_TYPE,
  ALLERGY_SEVERITY,
  CLINICAL_LIMITS,
  MEDICAL_RECORD_NEW_STATUS,
  MEDICAL_RECORD_STATUS,
} from '../../domain/constants/clinical.constants';

const ALLERGEN_TYPES = Object.values(ALLERGEN_TYPE);
const ALLERGY_SEVERITIES = Object.values(ALLERGY_SEVERITY);

// ───────────────────────── Tiền sử & dị ứng ─────────────────────────

export class UpdateClinicalProfileDto {
  @ApiPropertyOptional({ description: 'Tiền sử bệnh bản thân', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  medicalHistory?: string | null;

  @ApiPropertyOptional({ description: 'Tiền sử gia đình', nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  familyHistory?: string | null;
}

export class CreateAllergyDto {
  @ApiProperty({ description: 'Tác nhân gây dị ứng (tên thuốc, hoạt chất, thức ăn...)', example: 'Penicillin' })
  @IsNotEmpty()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  allergen: string;

  @ApiProperty({ enum: ALLERGEN_TYPES, example: ALLERGEN_TYPE.DRUG })
  @IsIn(ALLERGEN_TYPES)
  allergenType: string;

  @ApiPropertyOptional({ description: 'Biểu hiện phản ứng', example: 'Nổi mề đay, khó thở' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  reaction?: string | null;

  @ApiPropertyOptional({ enum: ALLERGY_SEVERITIES })
  @IsOptional()
  @IsIn(ALLERGY_SEVERITIES)
  severity?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  note?: string | null;
}

export class UpdateAllergyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsNotEmpty()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  allergen?: string;

  @ApiPropertyOptional({ enum: ALLERGEN_TYPES })
  @IsOptional()
  @IsIn(ALLERGEN_TYPES)
  allergenType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  reaction?: string | null;

  @ApiPropertyOptional({ enum: ALLERGY_SEVERITIES })
  @IsOptional()
  @IsIn(ALLERGY_SEVERITIES)
  severity?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  note?: string | null;
}

export class AllergyResponseDto {
  @ApiProperty() id: string;
  @ApiProperty() patientId: string;
  @ApiProperty() allergen: string;
  @ApiProperty({ enum: ALLERGEN_TYPES }) allergenType: string;
  @ApiPropertyOptional({ nullable: true }) reaction: string | null;
  @ApiPropertyOptional({ enum: ALLERGY_SEVERITIES, nullable: true }) severity: string | null;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
}

export class ClinicalProfileResponseDto {
  @ApiProperty() patientId: string;
  @ApiPropertyOptional({ nullable: true }) medicalHistory: string | null;
  @ApiPropertyOptional({ nullable: true }) familyHistory: string | null;
  @ApiProperty({ type: [AllergyResponseDto] }) allergies: AllergyResponseDto[];
}

// ───────────────────────── Bệnh án ─────────────────────────

export class DiagnosisInputDto {
  @ApiPropertyOptional({ description: 'ID mã ICD-10 trong danh mục. Bỏ trống nếu chẩn đoán tự do.' })
  @IsOptional()
  @IsUUID()
  icd10Id?: string | null;

  @ApiPropertyOptional({ description: 'Tên chẩn đoán (bắt buộc nếu không có icd10Id)' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  name?: string | null;

  @ApiProperty({ description: 'Chẩn đoán chính' })
  @IsBoolean()
  isPrimary: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  note?: string | null;
}

export class SaveMedicalRecordDto {
  @ApiPropertyOptional({ description: 'S – Triệu chứng cơ năng, bệnh sử' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  subjective?: string | null;

  @ApiPropertyOptional({ description: 'O – Khám thực thể, chỉ số khách quan' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  objective?: string | null;

  @ApiPropertyOptional({ description: 'A – Nhận định, biện luận' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  assessment?: string | null;

  @ApiPropertyOptional({ description: 'P – Kế hoạch điều trị' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  plan?: string | null;

  @ApiPropertyOptional({ description: 'Lời dặn cho bệnh nhân (hiện trên app)' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  advice?: string | null;

  @ApiPropertyOptional({ description: 'Ngày hẹn tái khám (YYYY-MM-DD)', nullable: true })
  @IsOptional()
  @IsDateString()
  followUpDate?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  followUpNote?: string | null;

  @ApiPropertyOptional({
    type: [DiagnosisInputDto],
    description: 'Danh sách chẩn đoán. Gửi lên thì THAY TOÀN BỘ; bỏ trống thì giữ nguyên.',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(CLINICAL_LIMITS.MAX_DIAGNOSES)
  @ValidateNested({ each: true })
  @Type(() => DiagnosisInputDto)
  diagnoses?: DiagnosisInputDto[];
}

export class DiagnosisResponseDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional({ nullable: true }) icd10Id: string | null;
  @ApiPropertyOptional({ nullable: true }) code: string | null;
  @ApiProperty() name: string;
  @ApiProperty() isPrimary: boolean;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
}

// ───────────────────────── Đơn thuốc ─────────────────────────

export class PrescriptionItemInputDto {
  @ApiPropertyOptional({ description: 'ID thuốc trong danh mục. Bỏ trống nếu thuốc ngoài danh mục.' })
  @IsOptional()
  @IsUUID()
  medicationId?: string | null;

  @ApiPropertyOptional({ description: 'Tên thuốc (bắt buộc nếu không có medicationId)' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  medicationName?: string | null;

  @ApiPropertyOptional({ description: 'Hoạt chất (dùng kiểm tra dị ứng khi thuốc ngoài danh mục)' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  activeIngredient?: string | null;

  @ApiPropertyOptional({ description: 'Đơn vị (khi thuốc ngoài danh mục)', example: 'viên' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  unit?: string | null;

  @ApiProperty({ description: 'Số lượng cấp', example: 14 })
  @IsNumber()
  @Min(0)
  @Max(CLINICAL_LIMITS.MAX_QUANTITY)
  quantity: number;

  @ApiPropertyOptional({ description: 'Liều dùng', example: 'Sáng 1 viên, tối 1 viên sau ăn' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  dosage?: string | null;

  @ApiPropertyOptional({ description: 'Số ngày dùng', example: 7 })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(CLINICAL_LIMITS.MAX_PRESCRIPTION_DAYS)
  days?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  note?: string | null;

  @ApiPropertyOptional({ description: 'Lý do vẫn kê khi thuốc trùng dị ứng của bệnh nhân' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.SHORT_TEXT)
  allergyOverrideReason?: string | null;
}

export class SavePrescriptionDto {
  @ApiPropertyOptional({ description: 'Ghi chú đơn thuốc' })
  @IsOptional()
  @IsString()
  @MaxLength(CLINICAL_LIMITS.LONG_TEXT)
  note?: string | null;

  @ApiProperty({ type: [PrescriptionItemInputDto], description: 'Dòng thuốc – THAY TOÀN BỘ đơn hiện tại' })
  @IsArray()
  @ArrayMaxSize(CLINICAL_LIMITS.MAX_PRESCRIPTION_ITEMS)
  @ValidateNested({ each: true })
  @Type(() => PrescriptionItemInputDto)
  items: PrescriptionItemInputDto[];
}

export class PrescriptionItemResponseDto {
  @ApiProperty() id: string;
  @ApiPropertyOptional({ nullable: true }) medicationId: string | null;
  @ApiProperty() medicationName: string;
  @ApiPropertyOptional({ nullable: true }) activeIngredient: string | null;
  @ApiPropertyOptional({ nullable: true }) concentration: string | null;
  @ApiPropertyOptional({ nullable: true }) unit: string | null;
  @ApiProperty() quantity: number;
  @ApiPropertyOptional({ nullable: true }) dosage: string | null;
  @ApiPropertyOptional({ nullable: true }) days: number | null;
  @ApiPropertyOptional({ nullable: true }) route: string | null;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiPropertyOptional({ nullable: true }) allergyOverrideReason: string | null;
}

export class PrescriptionResponseDto {
  @ApiPropertyOptional({ nullable: true }) id: string | null;
  @ApiProperty() visitId: string;
  @ApiPropertyOptional({ nullable: true }) note: string | null;
  @ApiProperty({ type: [PrescriptionItemResponseDto] }) items: PrescriptionItemResponseDto[];
}

export class FollowUpAppointmentDto {
  @ApiProperty() id: string;
  @ApiProperty() appointmentCode: string;
  @ApiProperty({ example: '2027-01-05' }) appointmentDate: string;
  @ApiProperty({ example: '08:30' }) startTime: string;
}

export class MedicalRecordResponseDto {
  @ApiPropertyOptional({ nullable: true, description: 'null khi lượt khám chưa có bệnh án' }) id: string | null;
  @ApiProperty() visitId: string;
  @ApiPropertyOptional() visitCode?: string;
  @ApiProperty() patientId: string;
  @ApiPropertyOptional({ nullable: true }) doctorId: string | null;
  @ApiPropertyOptional({ nullable: true }) doctorName?: string | null;
  @ApiProperty({ enum: [...Object.values(MEDICAL_RECORD_STATUS), MEDICAL_RECORD_NEW_STATUS] }) status: string;
  @ApiProperty({ description: 'Được phép sửa (lượt khám còn mở và bệnh án chưa hoàn tất)' }) editable: boolean;
  @ApiPropertyOptional({ nullable: true }) subjective: string | null;
  @ApiPropertyOptional({ nullable: true }) objective: string | null;
  @ApiPropertyOptional({ nullable: true }) assessment: string | null;
  @ApiPropertyOptional({ nullable: true }) plan: string | null;
  @ApiPropertyOptional({ nullable: true }) advice: string | null;
  @ApiPropertyOptional({ nullable: true }) followUpDate: string | null;
  @ApiPropertyOptional({ nullable: true }) followUpNote: string | null;
  @ApiPropertyOptional({
    type: FollowUpAppointmentDto,
    nullable: true,
    description: 'Chỉ có ở kết quả hoàn tất bệnh án: lịch tái khám vừa tự tạo (null nếu không tạo được/không cần)',
  })
  followUpAppointment?: FollowUpAppointmentDto | null;
  @ApiPropertyOptional({ nullable: true }) finalizedAt: Date | null;
  @ApiProperty({ type: [DiagnosisResponseDto] }) diagnoses: DiagnosisResponseDto[];
  @ApiPropertyOptional({ type: PrescriptionResponseDto, nullable: true }) prescription?: PrescriptionResponseDto | null;
  @ApiPropertyOptional() createdAt?: Date;
  @ApiPropertyOptional() updatedAt?: Date;
}

export class AllergyConflictDto {
  @ApiProperty() itemIndex: number;
  @ApiProperty() medicationName: string;
  @ApiProperty() allergyId: string;
  @ApiProperty() allergen: string;
  @ApiPropertyOptional({ nullable: true }) severity: string | null;
  @ApiPropertyOptional({ description: 'Có khi thuốc cùng nhóm với tác nhân dị ứng (vd Penicillin → Amoxicillin)' }) drugClass?: string;
}
