import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';
import { PatientAccessService, type RequestUser } from '../../../../reception/infrastructure/services/patient-access.service';
import { HomeVisitService } from '../../../application/use-cases/home-visit.use-cases';
import {
  CancelHomeVisitDto,
  CarePlanResponseDto,
  CreateHomeVisitDto,
  CreateHomeVisitResultDto,
  HomeVisitOptionsDto,
  HomeVisitResponseDto,
} from '../../../application/dtos/home-visit.dto';

type AnyUser = RequestUser & BranchScopedUser;

/** Người bệnh gửi / theo dõi yêu cầu tại nhà (nhân viên tiếp nhận qua điện thoại cũng dùng POST này). */
@ApiTags('Khám & dịch vụ tại nhà – người bệnh')
@ApiBearerAuth()
@Controller('home-visits/patient')
@UseGuards(JwtAuthGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
export class HomeVisitPatientController {
  constructor(
    private readonly service: HomeVisitService,
    private readonly access: PatientAccessService,
    private readonly dataSource: DataSource,
  ) {}

  @Get('options')
  @ApiOperation({ summary: 'Danh sách dịch vụ tại nhà + dấu hiệu cấp cứu để sàng lọc' })
  @ApiResponse({ status: 200, type: HomeVisitOptionsDto })
  options(): HomeVisitOptionsDto {
    return this.service.getOptions();
  }

  @Post()
  @ApiOperation({ summary: 'Gửi yêu cầu tại nhà (có dấu hiệu cấp cứu → trả emergency=true, hướng dẫn gọi 115)' })
  @ApiResponse({ status: 201, type: CreateHomeVisitResultDto })
  @ApiResponse({ status: 400, description: 'Dữ liệu sai / ngày đã qua' })
  @ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ / chi nhánh' })
  async create(@CurrentUser() user: AnyUser, @Body() dto: CreateHomeVisitDto): Promise<CreateHomeVisitResultDto> {
    await this.access.assertCanAccessPatient(user, dto.patientId);
    const branchIds = this.access.isPatient(user) ? undefined : await resolveBranchFilter(this.dataSource, user);
    return this.service.request({ userId: user.sub, branchIds }, dto);
  }

  @Get('mine')
  @ApiOperation({ summary: 'Yêu cầu / chuyến đi tại nhà của 1 hồ sơ' })
  @ApiQuery({ name: 'patientId', required: true })
  @ApiResponse({ status: 200, type: [HomeVisitResponseDto] })
  @ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ' })
  async mine(@CurrentUser() user: AnyUser, @Query('patientId', ParseUUIDPipe) patientId: string): Promise<HomeVisitResponseDto[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.service.list({ patientIds: [patientId] });
  }

  @Get('care-plans')
  @ApiOperation({ summary: 'Kế hoạch chăm sóc tại nhà của 1 hồ sơ' })
  @ApiQuery({ name: 'patientId', required: true })
  @ApiResponse({ status: 200, type: [CarePlanResponseDto] })
  async plans(@CurrentUser() user: AnyUser, @Query('patientId', ParseUUIDPipe) patientId: string): Promise<CarePlanResponseDto[]> {
    await this.access.assertCanAccessPatient(user, patientId);
    return this.service.listPlans(patientId);
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Người bệnh hủy yêu cầu khi đội chưa lên đường' })
  @ApiResponse({ status: 201, type: HomeVisitResponseDto })
  @ApiResponse({ status: 400, description: 'Đội đã lên đường / đã đóng' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  async cancel(@CurrentUser() user: AnyUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CancelHomeVisitDto): Promise<HomeVisitResponseDto> {
    const owned = await this.access.getOwnedPatientIds(user);
    return this.service.cancelByPatient(owned, user.sub, id, dto.reason);
  }
}
