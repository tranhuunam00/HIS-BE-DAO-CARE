import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { RequireBranchPermission, BranchPermissionSource } from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { AUDIT_LOG_ACTION } from '../../../../auth/domain/constants/auth.constants';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { PatientAccessService, type RequestUser } from '../../../../reception/infrastructure/services/patient-access.service';
import {
  AllergyConflictDto,
  MedicalRecordResponseDto,
  PrescriptionResponseDto,
  SaveMedicalRecordDto,
  SavePrescriptionDto,
} from '../../../application/dtos/clinical.dto';
import {
  FinalizeMedicalRecordUseCase,
  GetVisitMedicalRecordUseCase,
  SaveMedicalRecordUseCase,
} from '../../../application/use-cases/medical-record.use-cases';
import { SavePrescriptionUseCase } from '../../../application/use-cases/prescription.use-cases';
import { writeClinicalAudit } from './clinical-audit.helper';

@ApiTags('Clinical – Bệnh án điện tử & đơn thuốc')
@Controller('visits/:visitId')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền / không phải hồ sơ của mình' })
@ApiResponse({ status: 404, description: 'Không tìm thấy lượt khám' })
export class MedicalRecordController {
  constructor(
    private readonly getRecord: GetVisitMedicalRecordUseCase,
    private readonly saveRecord: SaveMedicalRecordUseCase,
    private readonly finalizeRecord: FinalizeMedicalRecordUseCase,
    private readonly savePrescription: SavePrescriptionUseCase,
    private readonly patientAccess: PatientAccessService,
    private readonly audit: CreateAuditLogUseCase,
  ) {}

  @Get('medical-record')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({
    summary: 'Bệnh án + đơn thuốc của lượt khám',
    description: 'Chưa có bệnh án: trả khung trống status = NEW. Tài khoản bệnh nhân chỉ thấy bản đã hoàn tất.',
  })
  @ApiResponse({ status: 200, type: MedicalRecordResponseDto })
  async get(
    @CurrentUser() user: RequestUser,
    @Param('visitId', ParseUUIDPipe) visitId: string,
  ): Promise<MedicalRecordResponseDto> {
    const isPatient = this.patientAccess.isPatient(user);
    const result = await this.getRecord.execute(visitId, { finalizedOnly: isPatient });
    await this.patientAccess.assertCanAccessPatient(user, result.patientId);
    return result;
  }

  @Put('medical-record')
  @RequirePermissions(PERMISSIONS.EMR_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.VISIT_PARAM, param: 'visitId' })
  @ApiOperation({
    summary: 'Lưu nháp bệnh án SOAP, chẩn đoán, lời dặn, hẹn tái khám',
    description: 'Trường không gửi thì giữ nguyên. Gửi `diagnoses` thì thay toàn bộ danh sách chẩn đoán.',
  })
  @ApiResponse({ status: 200, type: MedicalRecordResponseDto })
  @ApiResponse({ status: 400, description: 'Lượt khám đã đóng / bệnh án đã hoàn tất / chẩn đoán không hợp lệ' })
  async save(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body() dto: SaveMedicalRecordDto,
    @Req() req: any,
  ): Promise<MedicalRecordResponseDto> {
    const result = await this.saveRecord.execute(visitId, dto);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.UPDATE_MEDICAL_RECORD, `Lưu bệnh án lượt khám ${result.visitCode ?? visitId}`);
    return result;
  }

  @Post('medical-record/finalize')
  @RequirePermissions(PERMISSIONS.EMR_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.VISIT_PARAM, param: 'visitId' })
  @ApiOperation({
    summary: 'Hoàn tất & khóa bệnh án',
    description: 'Bắt buộc có đúng 1 chẩn đoán chính. Sau khi hoàn tất, bệnh án và đơn thuốc chỉ đọc; bệnh nhân xem được trên app.',
  })
  @ApiResponse({ status: 201, type: MedicalRecordResponseDto })
  @ApiResponse({ status: 400, description: 'Thiếu chẩn đoán chính / đã hoàn tất / lượt khám đã đóng' })
  async finalize(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Req() req: any,
  ): Promise<MedicalRecordResponseDto> {
    const result = await this.finalizeRecord.execute(visitId, req?.user?.sub ?? null);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.FINALIZE_MEDICAL_RECORD, `Hoàn tất bệnh án lượt khám ${result.visitCode ?? visitId}`);
    return result;
  }

  @Put('prescription')
  @RequirePermissions(PERMISSIONS.EMR_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.VISIT_PARAM, param: 'visitId' })
  @ApiOperation({
    summary: 'Lưu đơn thuốc (thay toàn bộ dòng thuốc)',
    description: 'Thuốc trùng dị ứng loại DRUG của bệnh nhân bị từ chối (409) trừ khi dòng thuốc có allergyOverrideReason.',
  })
  @ApiResponse({ status: 200, type: PrescriptionResponseDto })
  @ApiResponse({ status: 400, description: 'Lượt khám đã đóng / bệnh án đã hoàn tất / thuốc không hợp lệ' })
  @ApiResponse({ status: 409, description: 'Trùng dị ứng – body có `conflicts`', type: [AllergyConflictDto] })
  async prescribe(
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Body() dto: SavePrescriptionDto,
    @Req() req: any,
  ): Promise<PrescriptionResponseDto> {
    const result = await this.savePrescription.execute(visitId, dto);
    await writeClinicalAudit(
      this.audit,
      req,
      AUDIT_LOG_ACTION.UPDATE_PRESCRIPTION,
      `Lưu đơn thuốc lượt khám ${visitId}: ${result.items.map((i) => i.medicationName).join(', ') || '(trống)'}`,
    );
    return result;
  }
}
