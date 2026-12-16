import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import type { CareUser } from '../../../application/use-cases/care.context';
import {
  AddMemberDto,
  AddScreeningDto,
  AddVaccinationDto,
  CreateHouseholdDto,
  IntakeQueryDto,
  PatientCounterUploadDto,
  RecordVitalDto,
  ToggleIntakeDto,
  UpdateHouseholdDto,
  UpdateMemberDto,
  VitalQueryDto,
} from '../../../application/dtos/care.dto';
import {
  AddHouseholdMemberUseCase,
  CreateHouseholdUseCase,
  GetHouseholdUseCase,
  GetMyHouseholdUseCase,
  RemoveHouseholdMemberUseCase,
  UpdateHouseholdMemberUseCase,
  UpdateHouseholdUseCase,
} from '../../../application/use-cases/household.use-cases';
import {
  ListPatientAlertsUseCase,
  ListVitalsUseCase,
  RecordVitalUseCase,
} from '../../../application/use-cases/vitals.use-cases';
import {
  ListPatientReferralsUseCase,
  PatientCounterUploadUseCase,
} from '../../../application/use-cases/referral.use-cases';
import {
  AddScreeningUseCase,
  AddVaccinationUseCase,
  DeleteVaccinationUseCase,
  ListScreeningsUseCase,
  ListVaccinationsUseCase,
  MedicationIntakeUseCase,
} from '../../../application/use-cases/prevention.use-cases';

const NO_CONTENT = 204;

/**
 * API dùng chung cho app bệnh nhân và nhân viên: hộ gia đình, chỉ số tại nhà, tiêm chủng,
 * kết quả tự sàng lọc, nhắc uống thuốc. Bệnh nhân chỉ truy cập hồ sơ của mình (kiểm ở use case).
 */
@ApiTags('Care - Hộ gia đình & dự phòng')
@ApiBearerAuth()
@Controller('care')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ này' })
export class CareController {
  constructor(
    private readonly myHousehold: GetMyHouseholdUseCase,
    private readonly getHousehold: GetHouseholdUseCase,
    private readonly createHousehold: CreateHouseholdUseCase,
    private readonly updateHousehold: UpdateHouseholdUseCase,
    private readonly addMember: AddHouseholdMemberUseCase,
    private readonly updateMember: UpdateHouseholdMemberUseCase,
    private readonly removeMember: RemoveHouseholdMemberUseCase,
    private readonly recordVital: RecordVitalUseCase,
    private readonly listVitals: ListVitalsUseCase,
    private readonly listAlerts: ListPatientAlertsUseCase,
    private readonly listReferrals: ListPatientReferralsUseCase,
    private readonly counterUpload: PatientCounterUploadUseCase,
    private readonly listVaccinations: ListVaccinationsUseCase,
    private readonly addVaccination: AddVaccinationUseCase,
    private readonly deleteVaccination: DeleteVaccinationUseCase,
    private readonly listScreenings: ListScreeningsUseCase,
    private readonly addScreening: AddScreeningUseCase,
    private readonly intakes: MedicationIntakeUseCase,
  ) {}

  // ── Hộ gia đình
  @Get('households/mine')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Hộ gia đình của tài khoản bệnh nhân (null nếu chưa tạo)',
  })
  @ApiResponse({ status: 200, description: 'Hộ, thành viên, nhóm chăm sóc' })
  mine(@CurrentUser() user: CareUser) {
    return this.myHousehold.execute(user);
  }

  @Get('households/:id')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Chi tiết hộ gia đình' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy hộ' })
  household(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.getHousehold.execute(user, id);
  }

  @Post('households')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary:
      'Tạo hộ gia đình với chủ hộ (trả hộ sẵn có nếu chủ hộ đã thuộc một hộ)',
  })
  @ApiResponse({ status: 201, description: 'Hộ gia đình' })
  create(@CurrentUser() user: CareUser, @Body() dto: CreateHouseholdDto) {
    return this.createHousehold.execute(user, dto);
  }

  @Patch('households/:id')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary:
      'Cập nhật hộ: tên (chủ hộ); chi nhánh, BSGĐ, điều dưỡng, môi trường sống (nhân viên)',
  })
  update(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHouseholdDto,
  ) {
    return this.updateHousehold.execute(user, id, dto);
  }

  @Post('households/:id/members')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Thêm thành viên (hồ sơ có sẵn hoặc người thân không có hồ sơ)',
  })
  @ApiResponse({ status: 409, description: 'Hồ sơ đã thuộc hộ khác' })
  add(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddMemberDto,
  ) {
    return this.addMember.execute(user, id, dto);
  }

  @Patch('household-members/:id')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Sửa quan hệ/quyền; ngưỡng cảnh báo, ngày ra viện (nhân viên)',
  })
  patchMember(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberDto,
  ) {
    return this.updateMember.execute(user, id, dto);
  }

  @Delete('household-members/:id')
  @HttpCode(NO_CONTENT)
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Xoá thành viên khỏi hộ (không xoá hồ sơ bệnh nhân)',
  })
  @ApiResponse({ status: NO_CONTENT, description: 'Đã xoá' })
  deleteMember(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.removeMember.execute(user, id);
  }

  // ── Chỉ số tại nhà
  @Get('patients/:patientId/vitals')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Chỉ số tại nhà (mới nhất trước)' })
  vitals(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query() q: VitalQueryDto,
  ) {
    return this.listVitals.execute(user, patientId, q);
  }

  @Post('patients/:patientId/vitals')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary:
      'Ghi chỉ số (HA, đường huyết, mạch, SpO2, cân nặng); vượt ngưỡng lần 2 liên tiếp → cảnh báo đỏ',
  })
  @ApiResponse({
    status: 201,
    description: '{ vital, alert, consecutiveAbnormal }',
  })
  @ApiResponse({ status: 400, description: 'Thiếu giá trị' })
  addVital(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: RecordVitalDto,
  ) {
    return this.recordVital.execute(user, patientId, dto);
  }

  @Get('patients/:patientId/alerts')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Cảnh báo của người bệnh' })
  alerts(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.listAlerts.execute(user, patientId);
  }

  // ── Chuyển tuyến (phía người bệnh)
  @Get('patients/:patientId/referrals')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Phiếu chuyển tuyến của người bệnh (kèm OTP khi còn hiệu lực)',
  })
  referrals(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.listReferrals.execute(user, patientId);
  }

  @Post('referrals/:id/patient-upload')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary:
      'Người bệnh tải lên kết quả khám chuyên khoa / giấy ra viện (hồi chuyển)',
  })
  upload(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PatientCounterUploadDto,
  ) {
    return this.counterUpload.execute(user, id, dto);
  }

  // ── Tiêm chủng
  @Get('patients/:patientId/vaccinations')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Mũi tiêm đã ghi nhận' })
  vaccinations(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.listVaccinations.execute(user, patientId);
  }

  @Post('patients/:patientId/vaccinations')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({
    summary: 'Khai báo (bệnh nhân) / ghi nhận (nhân viên) mũi tiêm',
  })
  addVaccine(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: AddVaccinationDto,
  ) {
    return this.addVaccination.execute(user, patientId, dto);
  }

  @Delete('vaccinations/:id')
  @HttpCode(NO_CONTENT)
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Xoá mũi tiêm tự khai báo' })
  removeVaccine(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.deleteVaccination.execute(user, id);
  }

  // ── Tự sàng lọc
  @Get('patients/:patientId/screenings')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Kết quả tự sàng lọc' })
  screenings(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.listScreenings.execute(user, patientId);
  }

  @Post('patients/:patientId/screenings')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Lưu kết quả tự sàng lọc vào hồ sơ thành viên' })
  addScreen(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: AddScreeningDto,
  ) {
    return this.addScreening.execute(user, patientId, dto);
  }

  // ── Uống thuốc
  @Get('patients/:patientId/intakes')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Liều đã uống trong khoảng ngày' })
  intakeList(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query() q: IntakeQueryDto,
  ) {
    return this.intakes.list(user, patientId, q.from, q.to);
  }

  @Post('patients/:patientId/intakes')
  @RequirePermissions(PERMISSIONS.PATIENT_READ)
  @ApiOperation({ summary: 'Đánh dấu / bỏ đánh dấu "Đã uống"' })
  intakeToggle(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: ToggleIntakeDto,
  ) {
    return this.intakes.toggle(user, patientId, dto);
  }
}
