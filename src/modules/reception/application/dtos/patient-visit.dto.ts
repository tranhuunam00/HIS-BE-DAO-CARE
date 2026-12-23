import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, IsNumber, IsInt, Min, Max, IsIn } from 'class-validator';
import {
  PATIENT_VISIT_STATUS,
  VISIT_PRIORITY,
  VITAL_LIMITS,
  type PatientVisitStatus,
  type VisitPriority,
} from '../../../../common/constants/workflow.constants';

export class CheckInDto {
  @ApiPropertyOptional({ description: 'ID của lịch hẹn đặt trước' })
  @IsOptional()
  @IsUUID()
  appointmentId?: string;

  @ApiPropertyOptional({
    description:
      'Dịch vụ khám ban đầu. Bỏ trống thì lấy dịch vụ của lịch hẹn (nếu có). Dịch vụ được thêm vào đơn với giá niêm yết.',
  })
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @ApiProperty({ description: 'ID của bệnh nhân' })
  @IsNotEmpty()
  @IsUUID()
  patientId: string;

  @ApiProperty({ description: 'ID của chi nhánh' })
  @IsNotEmpty()
  @IsUUID()
  branchId: string;

  @ApiPropertyOptional({ description: 'Phòng khám gán đầu tiên' })
  @IsOptional()
  @IsUUID()
  currentRoomId?: string;

  @ApiPropertyOptional({ description: 'Bác sĩ gán đầu tiên' })
  @IsOptional()
  @IsUUID()
  currentDoctorId?: string;

  @ApiPropertyOptional({ description: 'Lý do khám' })
  @IsOptional()
  @IsString()
  reason?: string;

  // Sinh hiệu ban đầu
  @ApiPropertyOptional({ description: 'Mạch (nhịp/phút)' })
  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(250)
  pulse?: number;

  @ApiPropertyOptional({ description: 'Huyết áp (e.g. 120/80)' })
  @IsOptional()
  @IsString()
  bloodPressure?: string;

  @ApiPropertyOptional({ description: 'Nhiệt độ (°C)' })
  @IsOptional()
  @IsNumber()
  temperature?: number;

  @ApiPropertyOptional({ description: 'Cân nặng (kg)' })
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional({ description: 'Chiều cao (cm)' })
  @IsOptional()
  @IsNumber()
  height?: number;

  @ApiPropertyOptional({ description: 'Cấp độ ưu tiên tiếp nhận', enum: VISIT_PRIORITY })
  @IsOptional()
  @IsString()
  @IsIn(Object.values(VISIT_PRIORITY))
  priorityLevel?: VisitPriority;
}

export class UpdateVitalSignsDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  pulse?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  bloodPressure?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  temperature?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  weight?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  height?: number;

  @ApiPropertyOptional({ description: 'SpO2 (%)' })
  @IsOptional()
  @IsInt()
  @Min(VITAL_LIMITS.SPO2_MIN)
  @Max(VITAL_LIMITS.SPO2_MAX)
  spo2?: number;
}

export class TransferRoomDto {
  @ApiProperty({ description: 'ID của phòng khám/phòng thực hiện mới' })
  @IsNotEmpty()
  @IsUUID()
  roomId: string;

  @ApiPropertyOptional({ description: 'Bác sĩ mới phụ trách phòng đó' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ description: 'Điều dưỡng mới phụ trách' })
  @IsOptional()
  @IsUUID()
  nurseId?: string;

  @ApiPropertyOptional({ description: 'Trạng thái chuyển', enum: PATIENT_VISIT_STATUS })
  @IsOptional()
  @IsString()
  @IsIn(Object.values(PATIENT_VISIT_STATUS))
  status?: PatientVisitStatus;
}

export class PatientVisitResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  visitCode: string;

  @ApiProperty()
  patientId: string;

  @ApiProperty({ required: false })
  patient?: any;

  @ApiProperty()
  branchId: string;

  @ApiProperty({ required: false })
  branch?: any;

  @ApiProperty({ required: false })
  appointmentId: string | null;

  @ApiProperty({ required: false })
  currentRoomId: string | null;

  @ApiProperty({ required: false })
  currentRoom?: any;

  @ApiProperty({ required: false })
  currentDoctorId: string | null;

  @ApiProperty({ required: false })
  currentDoctor?: any;

  @ApiProperty({ required: false })
  currentNurseId: string | null;

  @ApiProperty({ required: false })
  currentNurse?: any;

  @ApiProperty()
  queueNumber: number;

  @ApiProperty({ description: 'Cấp độ ưu tiên tiếp nhận' })
  priorityLevel: string;

  @ApiProperty({ required: false, description: 'Số thứ tự hiển thị' })
  queueCode: string | null;

  @ApiProperty()
  status: string;

  @ApiProperty({ required: false })
  reason: string | null;

  @ApiProperty({ required: false })
  pulse: number | null;

  @ApiProperty({ required: false })
  bloodPressure: string | null;

  @ApiProperty({ required: false })
  temperature: number | null;

  @ApiProperty({ required: false })
  weight: number | null;

  @ApiProperty({ required: false })
  height: number | null;

  @ApiProperty({ required: false, nullable: true, description: 'SpO2 (%)' })
  spo2?: number | null;

  @ApiProperty({
    required: false,
    nullable: true,
    description: 'Chẩn đoán từ bệnh án ĐÃ HOÀN TẤT (chẩn đoán chính đứng đầu, "mã - tên"; nối bằng "; "). null nếu chưa hoàn tất.',
  })
  diagnosis?: string | null;

  @ApiProperty({ required: false, nullable: true, description: 'Lời dặn từ bệnh án đã hoàn tất.' })
  advice?: string | null;

  @ApiProperty({
    required: false,
    type: [Object],
    description: 'Đơn thuốc của bệnh án đã hoàn tất: [{ name, instruction, quantity }]. Rỗng nếu chưa hoàn tất.',
  })
  prescriptions?: Array<{ name: string; instruction: string; quantity: string }>;

  @ApiProperty({ required: false })
  appointment?: any;

  @ApiPropertyOptional({ description: 'Đơn dịch vụ chỉ định liên quan' })
  order?: any;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}


/** Dịch vụ của lượt khám dành cho bệnh nhân xem: không lộ thông tin nhân viên ngoài họ tên. */
export class VisitServiceItemDto {
  @ApiProperty() id: string;
  @ApiProperty() serviceId: string;
  @ApiProperty({ nullable: true }) serviceCode: string | null;
  @ApiProperty({ nullable: true }) serviceName: string | null;
  @ApiProperty({ nullable: true, description: 'EXAMINATION | LAB_TEST | IMAGING | ...' }) category: string | null;
  @ApiProperty() quantity: number;
  @ApiProperty() price: number;
  @ApiProperty({ description: 'PENDING | IN_PROGRESS | COMPLETED | CANCELLED' }) status: string;
  @ApiProperty() isPaid: boolean;
  @ApiProperty({ description: 'NONE | PENDING | COMPLETED' }) resultStatus: string;
  @ApiProperty({ nullable: true, description: 'Chỉ có khi kết quả đã hoàn tất' }) resultNotes: string | null;
  @ApiProperty({ nullable: true, description: 'Họ tên người thực hiện' }) performedByName: string | null;
  @ApiProperty({ required: false, description: 'Có phiếu kết quả PDF (lấy link qua GET /visits/:id/services/:itemId/report-pdf)' })
  hasReportPdf?: boolean;
  @ApiProperty({
    required: false,
    type: () => [VisitResultFileDto],
    description: 'Tệp kết quả (PDF/ảnh) đã đính kèm; link qua GET /visits/:id/services/:itemId/files/:fileId',
  })
  resultFiles?: VisitResultFileDto[];
}

export class VisitResultFileDto {
  @ApiProperty() id: string;
  @ApiProperty() fileName: string;
  @ApiProperty() contentType: string;
}

export class ResultFileLinkResponseDto {
  @ApiProperty({ description: 'Link tạm (hết hạn sau 5 phút)' }) url: string;
  @ApiProperty() fileName: string;
  @ApiProperty() contentType: string;
  @ApiProperty() expiresAt: string;
}

export class ReportPdfLinkResponseDto {
  @ApiProperty({ description: 'Link tải tạm (hết hạn sau 5 phút)' }) url: string;
  @ApiProperty({ description: 'Phiên bản kết quả' }) version: number;
  @ApiProperty({ description: 'Thời điểm link hết hạn (ISO)' }) expiresAt: string;
}

export class VisitServicesResponseDto {
  @ApiProperty() visitId: string;
  @ApiProperty({ nullable: true }) orderCode: string | null;
  @ApiProperty({ nullable: true }) orderStatus: string | null;
  @ApiProperty() totalAmount: number;
  @ApiProperty({ type: [VisitServiceItemDto] }) items: VisitServiceItemDto[];
}
