import { Body, Controller, ForbiddenException, Get, Param, ParseIntPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';
import { PATIENT_ROLE_NAME } from '../../../../auth/domain/constants/auth.constants';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { HOME_VISIT_STATUSES, type HomeVisitStatus } from '../../../domain/home-visit.constants';
import { HomeVisitService } from '../../../application/use-cases/home-visit.use-cases';
import {
  AssignHomeVisitDto,
  CarePlanResponseDto,
  CreateCarePlanDto,
  HomeVisitResponseDto,
  ToggleChecklistDto,
  UpdateHomeVisitStatusDto,
} from '../../../application/dtos/home-visit.dto';

type StaffUser = BranchScopedUser & { sub: string };

/** Điều phối & đội tại nhà (mục 3.1). Người bệnh dùng HomeVisitPatientController. */
@ApiTags('Khám & dịch vụ tại nhà – điều phối')
@ApiBearerAuth()
@Controller('home-visits')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền / chi nhánh ngoài phạm vi' })
export class HomeVisitController {
  constructor(
    private readonly service: HomeVisitService,
    private readonly dataSource: DataSource,
  ) {}

  private async actor(user: StaffUser, branchId?: string) {
    if (user.roleName === PATIENT_ROLE_NAME) throw new ForbiddenException();
    return { userId: user.sub, branchIds: await resolveBranchFilter(this.dataSource, user, branchId) };
  }

  @Get()
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Danh sách yêu cầu / chuyến đi tại nhà theo chi nhánh, trạng thái, ngày' })
  @ApiQuery({ name: 'branchId', required: false })
  @ApiQuery({ name: 'status', required: false, enum: HOME_VISIT_STATUSES })
  @ApiQuery({ name: 'date', required: false, description: 'yyyy-mm-dd (ngày hẹn / ngày mong muốn)' })
  @ApiResponse({ status: 200, type: [HomeVisitResponseDto] })
  async list(
    @CurrentUser() user: StaffUser,
    @Query('branchId') branchId?: string,
    @Query('status') status?: string,
    @Query('date') date?: string,
  ): Promise<HomeVisitResponseDto[]> {
    const { branchIds } = await this.actor(user, branchId);
    return this.service.list({ branchIds, status: status || undefined, date: date || undefined });
  }

  @Get('care-plans')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Kế hoạch chăm sóc tại nhà của 1 người bệnh' })
  @ApiQuery({ name: 'patientId', required: true })
  @ApiResponse({ status: 200, type: [CarePlanResponseDto] })
  async listPlans(@CurrentUser() user: StaffUser, @Query('patientId', ParseUUIDPipe) patientId: string): Promise<CarePlanResponseDto[]> {
    await this.actor(user);
    return this.service.listPlans(patientId);
  }

  @Post('care-plans')
  @RequirePermissions(PERMISSIONS.VISIT_EXAM)
  @ApiOperation({ summary: 'Lập kế hoạch chăm sóc nhiều buổi (tự tạo từng buổi)' })
  @ApiResponse({ status: 201, type: CarePlanResponseDto })
  @ApiResponse({ status: 400, description: 'Ngày đã qua / dữ liệu sai' })
  async createPlan(@CurrentUser() user: StaffUser, @Body() dto: CreateCarePlanDto): Promise<CarePlanResponseDto> {
    return this.service.createPlan(await this.actor(user), dto);
  }

  @Get(':id')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Chi tiết 1 chuyến đi' })
  @ApiResponse({ status: 200, type: HomeVisitResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  async get(@CurrentUser() user: StaffUser, @Param('id', ParseUUIDPipe) id: string): Promise<HomeVisitResponseDto> {
    return this.service.get(await this.actor(user), id);
  }

  @Patch(':id/assign')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Phân công đội + giờ đến (hoặc đổi lịch)' })
  @ApiResponse({ status: 200, type: HomeVisitResponseDto })
  @ApiResponse({ status: 400, description: 'Trạng thái không cho phân công / ngày đã qua' })
  async assign(@CurrentUser() user: StaffUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignHomeVisitDto): Promise<HomeVisitResponseDto> {
    return this.service.assign(await this.actor(user), id, dto);
  }

  @Patch(':id/status')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Cập nhật chuyến đi: lên đường → đã đến → hoàn tất / hủy' })
  @ApiResponse({ status: 200, type: HomeVisitResponseDto })
  @ApiResponse({ status: 400, description: 'Sai thứ tự / checklist chưa xong / thiếu lý do hủy' })
  async status(
    @CurrentUser() user: StaffUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHomeVisitStatusDto,
  ): Promise<HomeVisitResponseDto> {
    return this.service.changeStatus(await this.actor(user), id, dto.status as HomeVisitStatus, dto.note);
  }

  @Patch(':id/checklist/:index')
  @RequirePermissions(PERMISSIONS.VISIT_WRITE)
  @ApiOperation({ summary: 'Đánh dấu 1 bước checklist (theo quy trình chuẩn)' })
  @ApiResponse({ status: 200, type: HomeVisitResponseDto })
  @ApiResponse({ status: 400, description: 'Bước không tồn tại / chuyến đi đã đóng' })
  async checklist(
    @CurrentUser() user: StaffUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('index', ParseIntPipe) index: number,
    @Body() dto: ToggleChecklistDto,
  ): Promise<HomeVisitResponseDto> {
    return this.service.toggleChecklist(await this.actor(user), id, index, dto.done);
  }
}
