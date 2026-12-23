import { Controller, Get, Post, Put, Param, Body, Query, UseGuards, Req, HttpCode, BadRequestException } from '@nestjs/common';
import { VISIT_MODES, type VisitMode } from '../../../../../common/constants/workflow.constants';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { DataSource } from 'typeorm';
import { StaffAwareThrottlerGuard } from '../../../../../common/guards/keyed-throttler.guards';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';
import { PUBLIC_THROTTLE } from '../../../../../common/constants/throttle.constants';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { RequireBranchPermission, BranchPermissionSource } from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { ListAppointmentsUseCase, GetAppointmentUseCase, CreateAppointmentUseCase, UpdateAppointmentUseCase, CancelAppointmentUseCase, GetDoctorBusySlotsUseCase } from '../../../application/use-cases/appointment.use-cases';
import { CreateAppointmentDto, UpdateAppointmentDto, AppointmentResponseDto, CancelAppointmentDto, DoctorBusySlotsQueryDto, BusySlotDto } from '../../../application/dtos/appointment.dto';
import { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { AUDIT_LOG_ACTION, AUDIT_LOG_MODULE } from '../../../../auth/domain/constants/auth.constants';
import { OptionalJwtAuthGuard } from '../../../../auth/presentation/http/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { PatientAccessService, redactStaffRelations, type RequestUser } from '../../../infrastructure/services/patient-access.service';

@ApiTags('Appointment Management (Lịch hẹn)')
@Controller('appointments')
export class AppointmentController {
  constructor(
    private readonly listAppointmentsUseCase: ListAppointmentsUseCase,
    private readonly getAppointmentUseCase: GetAppointmentUseCase,
    private readonly createAppointmentUseCase: CreateAppointmentUseCase,
    private readonly updateAppointmentUseCase: UpdateAppointmentUseCase,
    private readonly cancelAppointmentUseCase: CancelAppointmentUseCase,
    private readonly createAuditLogUseCase: CreateAuditLogUseCase,
    private readonly patientAccess: PatientAccessService,
    private readonly getDoctorBusySlotsUseCase: GetDoctorBusySlotsUseCase,
    private readonly dataSource: DataSource,
  ) {}

  @Get('busy-slots')
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: PUBLIC_THROTTLE })
  @ApiOperation({
    summary: 'Khung giờ đã có người đặt của bác sĩ trong ngày (Public)',
    description: 'Dùng để app bệnh nhân ẩn/khóa khung giờ đã kín. Chỉ trả giờ bắt đầu/kết thúc, không có thông tin bệnh nhân.',
  })
  @ApiResponse({ status: 200, type: [BusySlotDto] })
  @ApiResponse({ status: 400, description: 'doctorId/date/branchId không hợp lệ' })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  async getBusySlots(@Query() query: DoctorBusySlotsQueryDto): Promise<BusySlotDto[]> {
    return await this.getDoctorBusySlotsUseCase.execute(query);
  }

  @Get()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.APPOINTMENT_READ)
  @ApiOperation({ summary: 'Lấy danh sách lịch hẹn đặt trước (tài khoản bệnh nhân bắt buộc truyền patientId của mình)' })
  @ApiQuery({ name: 'patientId', required: false, description: 'Lọc theo bệnh nhân' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'doctorId', required: false })
  @ApiQuery({ name: 'date', required: false, description: 'Lọc ngày hẹn (YYYY-MM-DD)' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc trạng thái' })
  @ApiQuery({ name: 'phone', required: false, description: 'Lọc theo SĐT bệnh nhân' })
  @ApiQuery({ name: 'startDate', required: false, description: 'Lọc từ ngày (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, description: 'Lọc đến ngày (YYYY-MM-DD)' })
  @ApiQuery({ name: 'visitMode', required: false, enum: VISIT_MODES, description: 'Lọc theo hình thức khám' })
  @ApiResponse({ status: 200, type: [AppointmentResponseDto] })
  @ApiResponse({ status: 400, description: 'visitMode không hợp lệ' })
  async getAll(
    @CurrentUser() user: RequestUser,
    @Query('patientId') patientId?: string,
    @Query('branchId') branchId?: string,
    @Query('doctorId') doctorId?: string,
    @Query('date') date?: string,
    @Query('status') status?: string,
    @Query('phone') phone?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('visitMode') visitMode?: string,
  ): Promise<AppointmentResponseDto[]> {
    if (visitMode && !VISIT_MODES.includes(visitMode as VisitMode)) {
      throw new BadRequestException('visitMode không hợp lệ');
    }
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    // Nhân sự chỉ thấy lịch hẹn thuộc chi nhánh trong phạm vi tài khoản
    const branchIds = this.patientAccess.isPatient(user)
      ? undefined
      : await resolveBranchFilter(this.dataSource, user as BranchScopedUser, branchId);
    const appointments = await this.listAppointmentsUseCase.execute({ patientId, branchId, branchIds, doctorId, date, status, phone, startDate, endDate, visitMode });
    return this.patientAccess.redactForPatient(user, appointments);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.APPOINTMENT_READ)
  @ApiOperation({ summary: 'Xem chi tiết lịch hẹn' })
  @ApiResponse({ status: 200, type: AppointmentResponseDto })
  async getById(@CurrentUser() user: RequestUser, @Param('id') id: string): Promise<AppointmentResponseDto> {
    const appointment = await this.getAppointmentUseCase.execute(id);
    await this.patientAccess.assertCanAccessPatient(user, appointment.patientId);
    return this.patientAccess.redactForPatient(user, appointment);
  }

  @Post()
  // Xác thực trước để biết là nhân sự (không giới hạn) hay khách/bệnh nhân (giới hạn chống spam)
  @UseGuards(OptionalJwtAuthGuard, StaffAwareThrottlerGuard, PermissionsGuard)
  @RequireBranchPermission({ anyOf: ['canManageAppointment'], source: BranchPermissionSource.BODY_BRANCH })
  @ApiOperation({
    summary: 'Tạo lịch hẹn mới (Public - hỗ trợ đặt lịch không login)',
    description:
      'Khách chưa đăng nhập: luôn đi luồng vãng lai theo SĐT (patientId bị bỏ qua). ' +
      'Tài khoản bệnh nhân: patientId phải là hồ sơ của mình. Giới hạn tần suất theo SENSITIVE_RATE_LIMIT_*.',
  })
  @ApiResponse({ status: 201, type: AppointmentResponseDto })
  @ApiResponse({ status: 400, description: 'Ngày/giờ không hợp lệ' })
  @ApiResponse({ status: 409, description: 'Bác sĩ đã có lịch trùng khung giờ' })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  async create(@CurrentUser() user: RequestUser | undefined, @Body() dto: CreateAppointmentDto): Promise<AppointmentResponseDto> {
    if (!user) {
      dto.patientId = undefined;
    } else if (dto.patientId) {
      await this.patientAccess.assertCanAccessPatient(user, dto.patientId);
    } else if (this.patientAccess.isPatient(user)) {
      await this.patientAccess.assertCanAccessPatient(user, undefined);
    }
    const created = await this.createAppointmentUseCase.execute(dto);
    // Khách vãng lai và bệnh nhân không được thấy thông tin cá nhân của bác sĩ
    return user && !this.patientAccess.isPatient(user) ? created : redactStaffRelations(created);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.APPOINTMENT_WRITE)
  @RequireBranchPermission({ anyOf: ['canManageAppointment', 'canCheckIn'], source: BranchPermissionSource.APPOINTMENT_PARAM })
  @ApiOperation({ summary: 'Chỉnh sửa thông tin lịch hẹn (chỉ khi chưa check-in/hủy)' })
  @ApiResponse({ status: 200, type: AppointmentResponseDto })
  @ApiResponse({ status: 409, description: 'Lịch đã tiếp nhận/hủy hoặc trùng khung giờ bác sĩ' })
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdateAppointmentDto,
  ): Promise<AppointmentResponseDto> {
    const isPatient = this.patientAccess.isPatient(user);
    if (isPatient) {
      const appointment = await this.getAppointmentUseCase.execute(id);
      await this.patientAccess.assertCanAccessPatient(user, appointment.patientId);
    }
    const updated = await this.updateAppointmentUseCase.execute(id, dto, { isPatient });
    return this.patientAccess.redactForPatient(user, updated);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions(PERMISSIONS.APPOINTMENT_WRITE)
  @RequireBranchPermission({ anyOf: ['canManageAppointment'], source: BranchPermissionSource.APPOINTMENT_PARAM })
  @ApiOperation({
    summary: 'Hủy lịch hẹn',
    description:
      'Nhân viên: bắt buộc lý do, hủy được mọi lịch chưa tiếp nhận. ' +
      'Bệnh nhân: chỉ lịch của mình, lý do tùy chọn, trước giờ hẹn tối thiểu PATIENT_CANCEL_CUTOFF_MINUTES phút.',
  })
  @ApiResponse({ status: 200, type: AppointmentResponseDto })
  @ApiResponse({ status: 409, description: 'Lịch đã tiếp nhận/đã hủy hoặc quá sát giờ hẹn' })
  async cancel(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: CancelAppointmentDto,
    @Req() req: any,
  ): Promise<AppointmentResponseDto> {
    const isPatient = this.patientAccess.isPatient(user);
    if (isPatient) {
      const appointment = await this.getAppointmentUseCase.execute(id);
      await this.patientAccess.assertCanAccessPatient(user, appointment.patientId);
    }
    const result = await this.cancelAppointmentUseCase.execute(id, dto, { userId: user?.sub ?? null, isPatient });
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: req.user?.staffName || req.user?.username || req.user?.email,
      userRole: req.user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.CANCEL_APPOINTMENT,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description:
        `${isPatient ? 'Bệnh nhân tự hủy' : 'Hủy'} lịch hẹn ${result.appointmentCode}` +
        (result.cancelReason ? ` – lý do: ${result.cancelReason}` : ''),
      ipAddress: req.ip,
    });
    return this.patientAccess.redactForPatient(user, result);
  }
}
