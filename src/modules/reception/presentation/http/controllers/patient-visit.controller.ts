import { Controller, Get, Post, Put, Patch, Param, Body, Query, UseGuards, Req } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { RequireBranchPermission, BranchPermissionSource } from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { PatientAccessService, type RequestUser } from '../../../infrastructure/services/patient-access.service';
import { PATIENT_VISIT_STATUS } from '../../../../../common/constants/workflow.constants';
import {
  ListPatientVisitsUseCase,
  GetPatientVisitUseCase,
  CheckInUseCase,
  UpdateVitalSignsUseCase,
  TransferRoomUseCase,
  ConfirmResultsWaitUseCase,
  AcceptPatientUseCase,
  CompletePatientUseCase,
  GetVisitServicesUseCase,
} from '../../../application/use-cases/patient-visit.use-cases';
import { CheckInDto, UpdateVitalSignsDto, TransferRoomDto, PatientVisitResponseDto, VisitServicesResponseDto, ReportPdfLinkResponseDto, ResultFileLinkResponseDto } from '../../../application/dtos/patient-visit.dto';
import { VisitReportDocumentService } from '../../../infrastructure/services/visit-report-document.service';
import { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { RoomOrmEntity } from '../../../../org/infrastructure/database/room.entity';
import { StaffOrmEntity } from '../../../../org/infrastructure/database/staff.entity';
import { AUDIT_LOG_ACTION, AUDIT_LOG_MODULE } from '../../../../auth/domain/constants/auth.constants';

@ApiTags('Patient Visit & Queue Management (Đón tiếp & Điều phối)')
@Controller('visits')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class PatientVisitController {
  constructor(
    private readonly listPatientVisitsUseCase: ListPatientVisitsUseCase,
    private readonly getPatientVisitUseCase: GetPatientVisitUseCase,
    private readonly checkInUseCase: CheckInUseCase,
    private readonly updateVitalSignsUseCase: UpdateVitalSignsUseCase,
    private readonly transferRoomUseCase: TransferRoomUseCase,
    private readonly confirmResultsWaitUseCase: ConfirmResultsWaitUseCase,
    private readonly acceptPatientUseCase: AcceptPatientUseCase,
    private readonly completePatientUseCase: CompletePatientUseCase,
    private readonly createAuditLogUseCase: CreateAuditLogUseCase,
    private readonly dataSource: DataSource,
    private readonly patientAccess: PatientAccessService,
    private readonly getVisitServicesUseCase: GetVisitServicesUseCase,
    private readonly reportDocuments: VisitReportDocumentService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.VISIT_READ)
  @ApiOperation({ summary: 'Lấy danh sách hàng đợi điều phối lượt khám' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'roomId', required: false, description: 'Lọc theo phòng khám hiện tại' })
  @ApiQuery({ name: 'status', required: false, enum: PATIENT_VISIT_STATUS, description: 'Lọc trạng thái hàng đợi' })
  @ApiQuery({ name: 'date', required: false, description: 'Lọc ngày tạo lượt khám (YYYY-MM-DD)' })
  @ApiQuery({ name: 'startDate', required: false, description: 'Lọc từ ngày (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, description: 'Lọc đến ngày (YYYY-MM-DD)' })
  @ApiQuery({ name: 'doctorId', required: false, description: 'Lọc worklist theo bác sĩ đang/đã nhận ca' })
  @ApiQuery({ name: 'serviceId', required: false, description: 'Lọc worklist theo dịch vụ được chỉ định' })
  @ApiQuery({ name: 'patientId', required: false, description: 'Lọc theo ID bệnh nhân' })
  @ApiResponse({ status: 200, type: [PatientVisitResponseDto] })
  async getAll(
    @CurrentUser() user: RequestUser,
    @Query('branchId') branchId?: string,
    @Query('roomId') roomId?: string,
    @Query('status') status?: string,
    @Query('date') date?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('doctorId') doctorId?: string,
    @Query('serviceId') serviceId?: string,
    @Query('patientId') patientId?: string,
  ): Promise<PatientVisitResponseDto[]> {
    // Tài khoản bệnh nhân bắt buộc lọc theo hồ sơ của mình
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    // Nhân sự chỉ thấy lượt khám thuộc chi nhánh trong phạm vi tài khoản
    const branchIds = this.patientAccess.isPatient(user)
      ? undefined
      : await resolveBranchFilter(this.dataSource, user as BranchScopedUser, branchId);
    const visits = await this.listPatientVisitsUseCase.execute({ branchId, branchIds, roomId, status, date, startDate, endDate, doctorId, serviceId, patientId });
    return this.patientAccess.redactForPatient(user, visits);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.VISIT_READ)
  @ApiOperation({ summary: 'Xem chi tiết lượt khám & sinh hiệu' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async getById(@CurrentUser() user: RequestUser, @Param('id') id: string): Promise<PatientVisitResponseDto> {
    const visit = await this.getPatientVisitUseCase.execute(id);
    await this.patientAccess.assertCanAccessPatient(user, visit.patientId);
    return this.patientAccess.redactForPatient(user, visit);
  }

  @Get(':id/services')
  @RequirePermissions(PERMISSIONS.VISIT_READ)
  @ApiOperation({
    summary: 'Dịch vụ & kết quả của lượt khám (bệnh nhân chỉ xem lượt khám của mình)',
    description: 'Chỉ đọc. Ghi chú kết quả chỉ trả khi kết quả đã hoàn tất; người thực hiện chỉ có họ tên.',
  })
  @ApiResponse({ status: 200, type: VisitServicesResponseDto })
  @ApiResponse({ status: 403, description: 'Lượt khám không thuộc bệnh nhân của tài khoản' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt khám' })
  async getServices(@CurrentUser() user: RequestUser, @Param('id') id: string): Promise<VisitServicesResponseDto> {
    const patientId = await this.getVisitServicesUseCase.getVisitPatientId(id);
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    const result = await this.getVisitServicesUseCase.execute(id);
    const [withReport, files] = await Promise.all([
      this.reportDocuments.itemIdsWithReport(id),
      this.reportDocuments.resultFilesByItem(id),
    ]);
    result.items = result.items.map((item) => ({
      ...item,
      hasReportPdf: withReport.has(item.id),
      resultFiles: files.get(item.id) ?? [],
    }));
    return result;
  }

  @Get(':id/services/:itemId/report-pdf')
  @RequirePermissions(PERMISSIONS.VISIT_READ)
  @ApiOperation({
    summary:
      'Link xem phiếu kết quả PDF của 1 dịch vụ (bệnh nhân chỉ xem lượt khám của mình)',
    description:
      'Tệp ở bucket riêng tư; trả link tạm hết hạn sau 5 phút. Mỗi lần mở cần gọi lại để kiểm quyền.',
  })
  @ApiResponse({ status: 200, type: ReportPdfLinkResponseDto })
  @ApiResponse({
    status: 403,
    description: 'Lượt khám không thuộc bệnh nhân của tài khoản',
  })
  @ApiResponse({
    status: 404,
    description: 'Không có lượt khám / dịch vụ chưa có phiếu PDF',
  })
  async getReportPdf(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
  ): Promise<ReportPdfLinkResponseDto> {
    const patientId = await this.getVisitServicesUseCase.getVisitPatientId(id);
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    return this.reportDocuments.getReportLink(id, itemId);
  }

  @Get(':id/services/:itemId/files/:fileId')
  @RequirePermissions(PERMISSIONS.VISIT_READ)
  @ApiOperation({
    summary: 'Link xem tệp kết quả cận lâm sàng (bệnh nhân chỉ xem lượt khám của mình)',
    description: 'Tệp ở bucket riêng tư; chỉ khi kết quả đã hoàn tất. Link hết hạn sau 5 phút.',
  })
  @ApiResponse({ status: 200, type: ResultFileLinkResponseDto })
  @ApiResponse({ status: 403, description: 'Lượt khám không thuộc bệnh nhân của tài khoản' })
  @ApiResponse({ status: 404, description: 'Không có lượt khám / tệp' })
  async getResultFile(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Param('fileId') fileId: string,
  ): Promise<ResultFileLinkResponseDto> {
    const patientId = await this.getVisitServicesUseCase.getVisitPatientId(id);
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    return this.reportDocuments.getResultFileLink(id, itemId, fileId);
  }

  @Post('check-in')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @RequireBranchPermission({ anyOf: ['canCheckIn'], source: BranchPermissionSource.BODY_BRANCH })
  @ApiOperation({ summary: 'Tiếp nhận bệnh nhân khám (Check-in), sinh số thứ tự (STT)' })
  @ApiResponse({ status: 201, type: PatientVisitResponseDto })
  async checkIn(@Body() dto: CheckInDto, @Req() req: any): Promise<PatientVisitResponseDto> {
    const result = await this.checkInUseCase.execute(dto);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.CHECK_IN,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Tiếp nhận bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode}), STT: ${result.queueNumber}`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Put(':id/vitals')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @RequireBranchPermission({ anyOf: ['canCheckIn', 'canPerformExam'], source: BranchPermissionSource.VISIT_PARAM })
  @ApiOperation({ summary: 'Cập nhật chỉ số sinh hiệu bệnh nhân' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async updateVitals(@Param('id') id: string, @Body() dto: UpdateVitalSignsDto, @Req() req: any): Promise<PatientVisitResponseDto> {
    const result = await this.updateVitalSignsUseCase.execute(id, dto);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.UPDATE_VITALS,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Cập nhật sinh hiệu bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode}): Mạch ${dto.pulse || '-'}, Huyết áp ${dto.bloodPressure || '-'}, Nhiệt độ ${dto.temperature || '-'}`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Patch(':id/transfer')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @RequireBranchPermission({ anyOf: ['canCheckIn', 'canPerformExam', 'canConcludeExam', 'canExecuteLaboratory', 'canCollectPayment'], source: BranchPermissionSource.VISIT_PARAM })
  @ApiOperation({ summary: 'Điều phối chuyển phòng khám / gán bác sĩ' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async transferRoom(@Param('id') id: string, @Body() dto: TransferRoomDto, @Req() req: any): Promise<PatientVisitResponseDto> {
    let roomName = dto.roomId || 'N/A';
    let doctorName = dto.doctorId || 'N/A';
    try {
      if (dto.roomId) {
        const room = await this.dataSource.getRepository(RoomOrmEntity).findOneBy({ id: dto.roomId });
        if (room) roomName = room.name;
      }
      if (dto.doctorId) {
        const doc = await this.dataSource.getRepository(StaffOrmEntity).findOneBy({ id: dto.doctorId });
        if (doc) doctorName = doc.fullName;
      }
    } catch {}

    const result = await this.transferRoomUseCase.execute(id, dto);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.TRANSFER_ROOM,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Điều phối bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode}) đến phòng "${roomName}"${dto.doctorId ? `, BS nhận: "${doctorName}"` : ''}`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Patch(':id/confirm-results-wait')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @RequireBranchPermission({ anyOf: ['canCheckIn', 'canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.VISIT_PARAM })
  @ApiOperation({ summary: 'Xác nhận chờ kết quả khi đã xong hết dịch vụ' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async confirmResultsWait(@Param('id') id: string, @Req() req: any): Promise<PatientVisitResponseDto> {
    const result = await this.confirmResultsWaitUseCase.execute(id);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.CONFIRM_RESULTS_WAIT,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Xác nhận bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode}) chờ trả kết quả cận lâm sàng`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Patch(':id/accept')
  @RequirePermissions(PERMISSIONS.VISIT_EXAM)
  @RequireBranchPermission({ anyOf: ['canPerformExam'], source: BranchPermissionSource.VISIT_PARAM })
  @ApiOperation({ summary: 'Bác sĩ tiếp nhận bệnh nhân vào phòng khám/CLS' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async acceptPatient(
    @Param('id') id: string,
    @Body() body: { doctorId?: string },
    @Req() req: any,
  ): Promise<PatientVisitResponseDto> {
    const result = await this.acceptPatientUseCase.execute(id, body?.doctorId);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.ACCEPT_PATIENT,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Bác sĩ nhận bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode}) vào khám thực tế`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Patch(':id/complete')
  @RequirePermissions(PERMISSIONS.VISIT_EXAM)
  @RequireBranchPermission({ anyOf: ['canConcludeExam'], source: BranchPermissionSource.VISIT_PARAM })
  @ApiOperation({ summary: 'Bác sĩ kết thúc khám / kết luận lượt khám' })
  @ApiResponse({ status: 200, type: PatientVisitResponseDto })
  async completePatient(@Param('id') id: string, @Req() req: any): Promise<PatientVisitResponseDto> {
    const result = await this.completePatientUseCase.execute(id);
    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.COMPLETE_PATIENT,
      module: AUDIT_LOG_MODULE.RECEPTION,
      description: `Bác sĩ kết luận hoàn thành lượt khám cho bệnh nhân "${result.patient?.fullName || 'N/A'}" (Mã LK: ${result.visitCode})`,
      ipAddress: req.ip,
    });
    return result;
  }
}
