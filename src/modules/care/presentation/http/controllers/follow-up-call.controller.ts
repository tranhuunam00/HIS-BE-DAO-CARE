import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { FOLLOW_UP_CALL_STATUSES } from '../../../domain/policies/post-visit.policy';
import { FollowUpCallResponseDto, UpdateFollowUpCallDto } from '../../../application/dtos/follow-up-call.dto';
import { ListFollowUpCallsUseCase, UpdateFollowUpCallUseCase } from '../../../application/use-cases/follow-up-call.use-cases';

/** Gọi hỏi thăm 48h sau khám (mục 2.6). Chỉ nhân viên, theo phạm vi chi nhánh. */
@ApiTags('Care - Theo dõi sau khám')
@ApiBearerAuth()
@Controller('care/follow-up-calls')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền / chi nhánh ngoài phạm vi' })
export class FollowUpCallController {
  constructor(
    private readonly listCalls: ListFollowUpCallsUseCase,
    private readonly updateCall: UpdateFollowUpCallUseCase,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({ summary: 'Danh sách gọi hỏi thăm sau khám (mặc định: chưa gọi xong, theo hạn)' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: FOLLOW_UP_CALL_STATUSES })
  @ApiResponse({ status: 200, type: [FollowUpCallResponseDto] })
  @ApiResponse({ status: 400, description: 'Trạng thái không hợp lệ' })
  async list(
    @CurrentUser() user: BranchScopedUser,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
  ): Promise<FollowUpCallResponseDto[]> {
    const branchIds = await resolveBranchFilter(this.dataSource, user, branchId);
    return this.listCalls.execute(branchIds, status);
  }

  @Patch(':id')
  @RequirePermissions(PERMISSIONS.EMR_READ)
  @ApiOperation({ summary: 'Ghi kết quả gọi: đã gọi / không nghe máy / bỏ qua' })
  @ApiResponse({ status: 200, type: FollowUpCallResponseDto })
  @ApiResponse({ status: 400, description: 'Thiếu ghi chú / việc đã đóng' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  async update(
    @CurrentUser() user: BranchScopedUser & { sub?: string },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFollowUpCallDto,
  ): Promise<FollowUpCallResponseDto> {
    const branchIds = await resolveBranchFilter(this.dataSource, user);
    return this.updateCall.execute(id, dto, { userId: user?.sub ?? null, branchIds });
  }
}
