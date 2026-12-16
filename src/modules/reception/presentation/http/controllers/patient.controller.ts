import { Controller, Get, Post, Put, Param, Body, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { RequireBranchPermission, BranchPermissionSource } from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { ListPatientsUseCase, GetPatientUseCase, CreatePatientUseCase, UpdatePatientUseCase } from '../../../application/use-cases/patient.use-cases';
import { ResetPatientPasswordUseCase } from '../../../application/use-cases/reset-patient-password.use-case';
import { CreatePatientDto, UpdatePatientDto, PatientResponseDto } from '../../../application/dtos/patient.dto';
import { ResetPasswordDto } from '../../../../auth/application/dtos/user-admin.dto';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import {
  PatientAccessService,
  PATIENT_ACCESS_MESSAGES,
  type RequestUser,
} from '../../../infrastructure/services/patient-access.service';

@ApiTags('Patient Profile Management (Lễ tân)')
@Controller('patients')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class PatientController {
  constructor(
    private readonly listPatientsUseCase: ListPatientsUseCase,
    private readonly getPatientUseCase: GetPatientUseCase,
    private readonly createPatientUseCase: CreatePatientUseCase,
    private readonly updatePatientUseCase: UpdatePatientUseCase,
    private readonly resetPatientPasswordUseCase: ResetPatientPasswordUseCase,
    private readonly patientAccess: PatientAccessService,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Tìm kiếm và lấy danh sách hồ sơ bệnh nhân (tài khoản bệnh nhân chỉ thấy hồ sơ của mình)' })
  @ApiQuery({ name: 'search', required: false, description: 'Từ khóa tìm kiếm (tên, số điện thoại, mã bệnh nhân)' })
  @ApiResponse({ status: 200, type: [PatientResponseDto] })
  async getAll(
    @CurrentUser() user: RequestUser,
    @Query('search') search?: string,
  ): Promise<PatientResponseDto[]> {
    if (this.patientAccess.isPatient(user)) {
      const ownedIds = await this.patientAccess.getOwnedPatientIds(user);
      const list = await this.listPatientsUseCase.execute(search);
      return list.filter((patient) => ownedIds.includes(patient.id));
    }
    return await this.listPatientsUseCase.execute(search);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Xem hồ sơ chi tiết của bệnh nhân' })
  @ApiResponse({ status: 200, type: PatientResponseDto })
  @ApiResponse({ status: 403, description: 'Tài khoản bệnh nhân truy cập hồ sơ không thuộc mình' })
  async getById(@CurrentUser() user: RequestUser, @Param('id') id: string): Promise<PatientResponseDto> {
    await this.patientAccess.assertCanAccessPatient(user, id);
    return await this.getPatientUseCase.execute(id);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.PATIENT_WRITE)
  @RequireBranchPermission({ anyOf: ['canRegisterPatient'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Tạo mới hồ sơ bệnh nhân' })
  @ApiResponse({ status: 201, type: PatientResponseDto })
  @ApiResponse({ status: 409, description: 'Trùng SĐT hoặc CCCD' })
  async create(@CurrentUser() user: RequestUser, @Body() dto: CreatePatientDto): Promise<PatientResponseDto> {
    if (this.patientAccess.isPatient(user)) {
      if (dto.username || dto.password) {
        throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.STAFF_ONLY);
      }
      // Hồ sơ người thân tạo từ cổng bệnh nhân được gắn vào email tài khoản
      if (!dto.email) {
        dto.email = (await this.patientAccess.getAccountRealEmail(user)) ?? undefined;
      }
      await this.patientAccess.assertContactBelongsToAccount(user, { email: dto.email, phone: dto.phone });
    }
    return await this.createPatientUseCase.execute(dto);
  }

  @Put(':id')
  @RequirePermissions(PERMISSIONS.PATIENT_WRITE)
  @RequireBranchPermission({ anyOf: ['canUpdatePatient'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Cập nhật hồ sơ bệnh nhân' })
  @ApiResponse({ status: 200, type: PatientResponseDto })
  @ApiResponse({ status: 409, description: 'Trùng SĐT hoặc CCCD' })
  async update(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: UpdatePatientDto,
  ): Promise<PatientResponseDto> {
    if (this.patientAccess.isPatient(user)) {
      await this.patientAccess.assertCanAccessPatient(user, id);
      if (dto.username || dto.password) {
        throw new ForbiddenException(PATIENT_ACCESS_MESSAGES.STAFF_ONLY);
      }
      const current = await this.getPatientUseCase.execute(id);
      await this.patientAccess.assertContactBelongsToAccount(user, {
        email: dto.email !== undefined ? dto.email : current.email,
        phone: dto.phone !== undefined ? dto.phone : current.phone,
      });
    }
    return await this.updatePatientUseCase.execute(id, dto);
  }

  @Post(':id/reset-password')
  @RequirePermissions(PERMISSIONS.PATIENT_WRITE)
  @RequireBranchPermission({ anyOf: ['canUpdatePatient'], source: BranchPermissionSource.ACTIVE_BRANCH })
  @ApiOperation({ summary: 'Reset mật khẩu hoặc cấp tài khoản mới cho bệnh nhân (chỉ nhân viên)' })
  @ApiResponse({ status: 200, description: 'Reset mật khẩu thành công' })
  async resetPassword(
    @CurrentUser() user: RequestUser,
    @Param('id') id: string,
    @Body() dto: ResetPasswordDto,
  ): Promise<{ message: string }> {
    this.patientAccess.assertStaff(user);
    await this.resetPatientPasswordUseCase.execute(id, dto.password);
    return { message: 'Reset mật khẩu thành công' };
  }
}
