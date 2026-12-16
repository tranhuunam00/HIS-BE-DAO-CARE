import {
  Body,
  Controller,
  Get,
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
  CreateReferralDto,
  PanelQueryDto,
  ReferralQueryDto,
  ReviewReferralDto,
  UpdateAlertDto,
} from '../../../application/dtos/care.dto';
import {
  GetCarePanelUseCase,
  GetPatientChartUseCase,
} from '../../../application/use-cases/panel.use-cases';
import { UpdateAlertUseCase } from '../../../application/use-cases/vitals.use-cases';
import {
  CreateReferralUseCase,
  ListReferralsUseCase,
  RemindReferralUseCase,
  ReviewReferralUseCase,
} from '../../../application/use-cases/referral.use-cases';

/** D-CARE Pro: Bảng điều khiển hộ, bệnh án tổng hợp, chuyển tuyến & hồi chuyển. Chỉ nhân viên. */
@ApiTags('Care - D-CARE Pro')
@ApiBearerAuth()
@Controller('care')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({
  status: 403,
  description: 'Chỉ dành cho nhân viên có quyền bệnh án',
})
export class CareStaffController {
  constructor(
    private readonly panel: GetCarePanelUseCase,
    private readonly chart: GetPatientChartUseCase,
    private readonly updateAlert: UpdateAlertUseCase,
    private readonly createReferral: CreateReferralUseCase,
    private readonly listReferrals: ListReferralsUseCase,
    private readonly reviewReferral: ReviewReferralUseCase,
    private readonly remindReferral: RemindReferralUseCase,
  ) {}

  @Get('panel')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({
    summary:
      'Bảng điều khiển hộ: phân tầng Xanh/Vàng/Đỏ, cảnh báo đỏ, hồi chuyển chờ rà soát, chỉ số chất lượng',
  })
  getPanel(@CurrentUser() user: CareUser, @Query() q: PanelQueryDto) {
    return this.panel.execute(user, q);
  }

  @Get('patients/:patientId/chart')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({
    summary:
      'Bệnh án tổng hợp: phả hệ, chỉ số, thuốc & tuân thủ, dòng thời gian',
  })
  @ApiResponse({ status: 404, description: 'Không tìm thấy người bệnh' })
  getChart(
    @CurrentUser() user: CareUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.chart.execute(user, patientId);
  }

  @Patch('alerts/:id')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({ summary: 'Cập nhật cảnh báo: đã gọi / đã xử lý' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy cảnh báo' })
  patchAlert(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateAlertDto,
  ) {
    return this.updateAlert.execute(user, id, dto);
  }

  @Get('referrals')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({
    summary: 'Theo dõi vòng chuyển tuyến khép kín + tỷ lệ hoàn tất',
  })
  referrals(@CurrentUser() user: CareUser, @Query() q: ReferralQueryDto) {
    return this.listReferrals.execute(user, q);
  }

  @Post('referrals')
  @RequirePermissions(PERMISSIONS.EMR_WRITE)
  @ApiOperation({
    summary:
      'Tạo & phát hành phiếu chuyển tuyến (liên kết 72 giờ + OTP gửi người bệnh)',
  })
  @ApiResponse({
    status: 201,
    description: 'Phiếu chuyển tuyến (không kèm OTP)',
  })
  create(@CurrentUser() user: CareUser, @Body() dto: CreateReferralDto) {
    return this.createReferral.execute(user, dto);
  }

  @Post('referrals/:id/review')
  @RequirePermissions(PERMISSIONS.EMR_WRITE)
  @ApiOperation({ summary: 'BSGĐ rà soát kết quả hồi chuyển → khép vòng' })
  @ApiResponse({ status: 400, description: 'Phiếu chưa có kết quả hồi chuyển' })
  review(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewReferralDto,
  ) {
    return this.reviewReferral.execute(user, id, dto.note);
  }

  @Post('referrals/:id/remind')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({
    summary: 'Nhắc người bệnh đi khám (gia hạn liên kết nếu đã hết hạn)',
  })
  remind(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.remindReferral.execute(user, id);
  }
}
