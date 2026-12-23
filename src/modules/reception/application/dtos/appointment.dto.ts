import { PATIENT_GENDER, type PatientGender } from '../../../../common/constants/workflow.constants';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsOptional, IsString, IsUUID, IsDateString, IsIn, MaxLength, Matches, IsArray, ArrayMaxSize } from 'class-validator';
import {
  APPOINTMENT_STATUS,
  VISIT_MODES,
  type AppointmentStatus,
  type VisitMode,
} from '../../../../common/constants/workflow.constants';

export class CreateAppointmentDto {
  @ApiPropertyOptional({ description: 'ID của bệnh nhân (nếu đã đăng nhập)' })
  @IsOptional()
  @IsUUID()
  patientId?: string;

  @ApiProperty({ description: 'ID của chi nhánh' })
  @IsNotEmpty()
  @IsUUID()
  branchId: string;

  @ApiPropertyOptional({ description: 'ID của bác sĩ khám' })
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional({ description: 'ID của phòng khám' })
  @IsOptional()
  @IsUUID()
  roomId?: string;

  @ApiPropertyOptional({ description: 'ID của dịch vụ khám' })
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional({ description: 'ID của chuyên khoa khám' })
  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @ApiProperty({ description: 'Ngày hẹn (YYYY-MM-DD)' })
  @IsNotEmpty()
  @IsDateString()
  appointmentDate: string;

  @ApiProperty({ description: 'Giờ bắt đầu (e.g. 09:00)' })
  @IsNotEmpty()
  @IsString()
  startTime: string;

  @ApiProperty({ description: 'Giờ kết thúc (e.g. 09:30)' })
  @IsNotEmpty()
  @IsString()
  endTime: string;

  @ApiPropertyOptional({ description: 'Ghi chú thêm' })
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Hình thức khám. Bỏ trống => CLINIC', enum: VISIT_MODES })
  @IsOptional()
  @IsIn(VISIT_MODES)
  visitMode?: VisitMode;

  @ApiPropertyOptional({ description: 'Danh sách URL ảnh triệu chứng / chỉ số máy đo (tối đa 10 ảnh)', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  symptomImages?: string[];

  @ApiPropertyOptional({ description: 'Số điện thoại liên hệ' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ description: 'Họ tên bệnh nhân (dành cho đặt lịch không login)' })
  @IsOptional()
  @IsString()
  patientFullName?: string;

  @ApiPropertyOptional({ description: 'Ngày sinh bệnh nhân YYYY-MM-DD (dành cho đặt lịch không login)' })
  @IsOptional()
  @IsString()
  patientDob?: string;

  @ApiPropertyOptional({
    description: 'Giới tính bệnh nhân (dành cho đặt lịch không login). Bỏ trống => OTHER',
    enum: PATIENT_GENDER,
  })
  @IsOptional()
  @IsIn(Object.values(PATIENT_GENDER))
  patientGender?: PatientGender;
}

export class UpdateAppointmentDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  doctorId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  roomId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  serviceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  specialtyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  appointmentDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  startTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endTime?: string;

  @ApiPropertyOptional({
    enum: [APPOINTMENT_STATUS.BOOKED, APPOINTMENT_STATUS.CONFIRMED],
    description: 'Chỉ nhân viên xác nhận lịch. Hủy: POST /appointments/:id/cancel; tiếp nhận: luồng check-in.',
  })
  @IsOptional()
  @IsString()
  @IsIn([APPOINTMENT_STATUS.BOOKED, APPOINTMENT_STATUS.CONFIRMED], {
    message: 'Chỉ đổi được trạng thái Đã đặt/Đã xác nhận. Hủy lịch dùng chức năng Hủy, tiếp nhận dùng Check-in.',
  })
  status?: AppointmentStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;

  @ApiPropertyOptional({ description: 'Hình thức khám', enum: VISIT_MODES })
  @IsOptional()
  @IsIn(VISIT_MODES)
  visitMode?: VisitMode;

  @ApiPropertyOptional({ description: 'Danh sách URL ảnh triệu chứng / chỉ số máy đo', type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(500, { each: true })
  symptomImages?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phone?: string;
}

export class CancelAppointmentDto {
  @ApiPropertyOptional({ description: 'Lý do hủy (bắt buộc với nhân viên)', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class AppointmentResponseDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  appointmentCode: string;

  @ApiProperty()
  patientId: string;

  @ApiProperty({ required: false })
  patient?: any;

  @ApiProperty()
  branchId: string;

  @ApiProperty({ required: false })
  branch?: any;

  @ApiProperty({ required: false })
  doctorId: string | null;

  @ApiProperty({ required: false })
  doctor?: any;

  @ApiProperty({ required: false })
  roomId: string | null;

  @ApiProperty({ required: false })
  room?: any;

  @ApiProperty({ required: false })
  serviceId: string | null;

  @ApiProperty({ required: false })
  service?: any;

  @ApiProperty({ required: false })
  specialtyId: string | null;

  @ApiProperty()
  appointmentDate: string;

  @ApiProperty()
  startTime: string;

  @ApiProperty()
  endTime: string;

  @ApiProperty()
  status: string;

  @ApiProperty({ required: false })
  notes: string | null;

  @ApiPropertyOptional({ type: [String], description: 'Ảnh triệu chứng / chỉ số máy đo' })
  symptomImages?: string[];

  @ApiProperty({ enum: VISIT_MODES, description: 'Hình thức khám' })
  visitMode: string;

  @ApiProperty({ required: false })
  phone: string | null;

  @ApiProperty()
  isGuest: boolean;

  @ApiPropertyOptional({ description: 'Lý do hủy (khi status = CANCELLED)' })
  cancelReason?: string | null;

  @ApiPropertyOptional()
  cancelledAt?: Date | null;

  @ApiPropertyOptional({ description: 'true nếu bệnh nhân tự hủy trên app' })
  cancelledByPatient?: boolean | null;

  @ApiProperty()
  createdAt: Date;

  @ApiProperty()
  updatedAt: Date;
}


export class DoctorBusySlotsQueryDto {
  @ApiProperty({ description: 'ID bác sĩ' })
  @IsUUID()
  doctorId: string;

  @ApiProperty({ description: 'Ngày khám YYYY-MM-DD', example: '2026-12-16' })
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'date phải có dạng YYYY-MM-DD' })
  date: string;

  @ApiPropertyOptional({ description: 'Chỉ tính lịch hẹn tại chi nhánh này' })
  @IsOptional()
  @IsUUID()
  branchId?: string;
}

/** Khung giờ đã có người đặt — không kèm thông tin bệnh nhân. */
export class BusySlotDto {
  @ApiProperty({ example: '09:00' })
  startTime: string;

  @ApiProperty({ example: '09:30' })
  endTime: string;
}
