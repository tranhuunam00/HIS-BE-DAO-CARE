import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Put, Req, UseGuards } from '@nestjs/common';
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
  AllergyResponseDto,
  ClinicalProfileResponseDto,
  CreateAllergyDto,
  MedicalRecordResponseDto,
  UpdateAllergyDto,
  UpdateClinicalProfileDto,
} from '../../../application/dtos/clinical.dto';
import {
  CreateAllergyUseCase,
  DeleteAllergyUseCase,
  GetClinicalProfileUseCase,
  UpdateAllergyUseCase,
  UpdateClinicalProfileUseCase,
} from '../../../application/use-cases/clinical-profile.use-cases';
import { ListPatientMedicalRecordsUseCase } from '../../../application/use-cases/medical-record.use-cases';
import { writeClinicalAudit } from './clinical-audit.helper';

@ApiTags('Clinical – Tiền sử, dị ứng & lịch sử bệnh án')
@Controller('patients/:patientId')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền / không phải hồ sơ của mình' })
export class ClinicalProfileController {
  constructor(
    private readonly getProfile: GetClinicalProfileUseCase,
    private readonly updateProfile: UpdateClinicalProfileUseCase,
    private readonly createAllergy: CreateAllergyUseCase,
    private readonly updateAllergy: UpdateAllergyUseCase,
    private readonly deleteAllergy: DeleteAllergyUseCase,
    private readonly listRecords: ListPatientMedicalRecordsUseCase,
    private readonly patientAccess: PatientAccessService,
    private readonly audit: CreateAuditLogUseCase,
  ) {}

  @Get('clinical-profile')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({ summary: 'Tiền sử bản thân, tiền sử gia đình và danh sách dị ứng' })
  @ApiResponse({ status: 200, type: ClinicalProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bệnh nhân' })
  async get(
    @CurrentUser() user: RequestUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<ClinicalProfileResponseDto> {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    return this.getProfile.execute(patientId);
  }

  @Put('clinical-profile')
  @RequirePermissions(PERMISSIONS.ALLERGY_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Cập nhật tiền sử bản thân / gia đình' })
  @ApiResponse({ status: 200, type: ClinicalProfileResponseDto })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bệnh nhân' })
  async update(
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: UpdateClinicalProfileDto,
    @Req() req: any,
  ): Promise<ClinicalProfileResponseDto> {
    const result = await this.updateProfile.execute(patientId, dto);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.UPDATE_CLINICAL_PROFILE, `Cập nhật tiền sử bệnh nhân ${patientId}`);
    return result;
  }

  @Post('allergies')
  @RequirePermissions(PERMISSIONS.ALLERGY_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Thêm dị ứng' })
  @ApiResponse({ status: 201, type: AllergyResponseDto })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bệnh nhân' })
  async addAllergy(
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: CreateAllergyDto,
    @Req() req: any,
  ): Promise<AllergyResponseDto> {
    const result = await this.createAllergy.execute(patientId, dto);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.ADD_ALLERGY, `Thêm dị ứng "${result.allergen}" cho bệnh nhân ${patientId}`);
    return result;
  }

  @Put('allergies/:allergyId')
  @RequirePermissions(PERMISSIONS.ALLERGY_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Sửa dị ứng' })
  @ApiResponse({ status: 200, type: AllergyResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy dị ứng' })
  async editAllergy(
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Param('allergyId', ParseUUIDPipe) allergyId: string,
    @Body() dto: UpdateAllergyDto,
    @Req() req: any,
  ): Promise<AllergyResponseDto> {
    const result = await this.updateAllergy.execute(patientId, allergyId, dto);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.UPDATE_ALLERGY, `Sửa dị ứng "${result.allergen}" của bệnh nhân ${patientId}`);
    return result;
  }

  @Delete('allergies/:allergyId')
  @RequirePermissions(PERMISSIONS.ALLERGY_WRITE)
  @RequireBranchPermission({ anyOf: ['canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Xóa dị ứng' })
  @ApiResponse({ status: 200, type: AllergyResponseDto, description: 'Dị ứng vừa xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy dị ứng' })
  async removeAllergy(
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Param('allergyId', ParseUUIDPipe) allergyId: string,
    @Req() req: any,
  ): Promise<AllergyResponseDto> {
    const result = await this.deleteAllergy.execute(patientId, allergyId);
    await writeClinicalAudit(this.audit, req, AUDIT_LOG_ACTION.DELETE_ALLERGY, `Xóa dị ứng "${result.allergen}" của bệnh nhân ${patientId}`);
    return result;
  }

  @Get('medical-records')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({ summary: 'Lịch sử bệnh án của bệnh nhân (mới nhất trước). Bệnh nhân chỉ thấy bản đã hoàn tất.' })
  @ApiResponse({ status: 200, type: [MedicalRecordResponseDto] })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bệnh nhân' })
  async history(
    @CurrentUser() user: RequestUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<MedicalRecordResponseDto[]> {
    await this.patientAccess.assertCanAccessPatient(user, patientId);
    return this.listRecords.execute(patientId, { finalizedOnly: this.patientAccess.isPatient(user) });
  }
}
