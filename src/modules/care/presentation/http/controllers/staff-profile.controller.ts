import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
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
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import type { CareUser } from '../../../application/use-cases/care.context';
import {
  ProfileChangeQueryDto,
  ReviewProfileChangeDto,
  SubmitProfileChangeDto,
  UpdateMyProfileDto,
} from '../../../application/dtos/staff-profile.dto';
import {
  CancelProfileChangeUseCase,
  GetMyStaffProfileUseCase,
  ListProfileChangesUseCase,
  ReviewProfileChangeUseCase,
  SubmitProfileChangeUseCase,
  UpdateMyStaffProfileUseCase,
} from '../../../application/use-cases/staff-profile.use-cases';
import {
  PROFILE_SECTION,
  STAFF_WRITE_PERMISSION,
} from '../../../domain/constants/staff-profile.constants';

/**
 * Hồ sơ cá nhân nhân viên (D-CARE Pro trang 60–61).
 * /care/me/profile: mọi nhân viên đã đăng nhập tự xem/sửa hồ sơ của mình (không cần quyền nhân sự).
 * /care/staff-profile-changes: phòng Nhân sự duyệt thay đổi học hàm, chuyên khoa, giấy phép.
 */
@ApiTags('Care - Hồ sơ cá nhân nhân viên')
@ApiBearerAuth()
@Controller('care')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
export class StaffProfileController {
  constructor(
    private readonly getMine: GetMyStaffProfileUseCase,
    private readonly updateMine: UpdateMyStaffProfileUseCase,
    private readonly submit: SubmitProfileChangeUseCase,
    private readonly cancel: CancelProfileChangeUseCase,
    private readonly listChanges: ListProfileChangesUseCase,
    private readonly reviewChange: ReviewProfileChangeUseCase,
  ) {}

  @Get('me/profile')
  @ApiOperation({
    summary:
      'Hồ sơ cá nhân của tôi: nhân sự, hành nghề, công khai, yêu cầu chờ duyệt, lịch sử',
  })
  @ApiResponse({
    status: 403,
    description: 'Tài khoản chưa gắn hồ sơ nhân viên',
  })
  me(@CurrentUser() user: CareUser) {
    return this.getMine.execute(user);
  }

  @Patch('me/profile')
  @ApiOperation({
    summary:
      'Tự cập nhật ngay: liên hệ công việc, ảnh đại diện, giới thiệu/tiểu sử, ngôn ngữ, thế mạnh, nơi làm việc khác',
  })
  @ApiResponse({
    status: 400,
    description: 'Dữ liệu không hợp lệ / không có thay đổi',
  })
  updateMe(@CurrentUser() user: CareUser, @Body() dto: UpdateMyProfileDto) {
    return this.updateMine.execute(user, dto);
  }

  @Post('me/profile/changes')
  @ApiOperation({
    summary:
      'Gửi duyệt thay đổi học hàm/học vị, chuyên khoa hoặc giấy phép hành nghề',
  })
  @ApiResponse({ status: 201, description: 'Yêu cầu chờ duyệt' })
  @ApiResponse({ status: 409, description: 'Số giấy phép đã được dùng' })
  submitChange(
    @CurrentUser() user: CareUser,
    @Body() dto: SubmitProfileChangeDto,
  ) {
    const payload =
      dto.section === PROFILE_SECTION.ACADEMIC
        ? dto.academic
        : dto.section === PROFILE_SECTION.SPECIALTY
          ? dto.specialty
          : dto.license;
    return this.submit.execute(user, dto.section, { ...payload! });
  }

  @Delete('me/profile/changes/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Huỷ yêu cầu đang chờ duyệt của tôi' })
  cancelChange(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.cancel.execute(user, id);
  }

  @Get('staff-profile-changes')
  @RequirePermissions(STAFF_WRITE_PERMISSION)
  @ApiOperation({ summary: 'Nhân sự: danh sách yêu cầu thay đổi hồ sơ' })
  changes(@Query() q: ProfileChangeQueryDto) {
    return this.listChanges.execute(q.status);
  }

  @Post('staff-profile-changes/:id/review')
  @RequirePermissions(STAFF_WRITE_PERMISSION)
  @ApiOperation({ summary: 'Nhân sự: duyệt (áp dụng vào hồ sơ) hoặc từ chối' })
  @ApiResponse({ status: 409, description: 'Yêu cầu đã được xử lý' })
  review(
    @CurrentUser() user: CareUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewProfileChangeDto,
  ) {
    return this.reviewChange.execute(user, id, dto.approve, dto.note);
  }
}
