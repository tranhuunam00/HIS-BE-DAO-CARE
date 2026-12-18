import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { HubService } from '../../application/services/hub.service';
import {
  CreateCrmCampaignDto,
  GeneratePayrollDto,
  UpdatePayrollDto,
  UpsertKpiTargetDto,
  UpsertSalaryConfigDto,
} from '../../application/dtos/hub.dto';

const HUB_ALLOWED_ROLES = new Set(['ADMIN', 'ACCOUNTANT']);

function assertStaff(user: any) {
  if (!user?.sub || user.roleName === PATIENT_ROLE_NAME || !HUB_ALLOWED_ROLES.has(user.roleName)) {
    throw new ForbiddenException('Chức năng Hub chuỗi chỉ dành cho quản trị viên / kế toán');
  }
}

@ApiTags('Hub - Chuỗi, BSC, Hòa vốn, Lương 3P & CRM')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('hub')
export class HubController {
  constructor(private readonly service: HubService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Tổng quan chuỗi, chỉ số BSC 4 góc nhìn & điểm hòa vốn từng chi nhánh' })
  getOverview(
    @CurrentUser() user: any,
    @Query('periodMonth') periodMonth?: string,
    @Query('branchId') branchId?: string,
  ) {
    assertStaff(user);
    const month = periodMonth || new Date().toISOString().slice(0, 7);
    return this.service.getChainOverview(month, branchId);
  }

  @Put('kpi-targets')
  @ApiOperation({ summary: 'Thiết lập mục tiêu KPI, định phí & tỷ lệ biến phí (tính hòa vốn) theo tháng' })
  upsertKpiTarget(@CurrentUser() user: any, @Body() dto: UpsertKpiTargetDto) {
    assertStaff(user);
    return this.service.upsertKpiTarget(user.sub, dto);
  }

  @Get('salary-configs')
  @ApiOperation({ summary: 'Cấu hình Lương 3P của nhân sự' })
  listSalaryConfigs(@CurrentUser() user: any) {
    assertStaff(user);
    return this.service.listSalaryConfigs();
  }

  @Put('salary-configs')
  @ApiOperation({ summary: 'Cập nhật cấu hình Lương 3P (P1 cơ bản, P2 phụ cấp, P3 hoa hồng lượt/doanh thu)' })
  upsertSalaryConfig(@CurrentUser() user: any, @Body() dto: UpsertSalaryConfigDto) {
    assertStaff(user);
    return this.service.upsertSalaryConfig(dto);
  }

  @Get('payrolls')
  @ApiOperation({ summary: 'Danh sách bảng công & lương 3P theo kỳ' })
  listPayrolls(
    @CurrentUser() user: any,
    @Query('periodMonth') periodMonth?: string,
    @Query('branchId') branchId?: string,
  ) {
    assertStaff(user);
    const month = periodMonth || new Date().toISOString().slice(0, 7);
    return this.service.listPayrolls(month, branchId);
  }

  @Post('payrolls/generate')
  @ApiOperation({ summary: 'Tính tự động bảng lương 3P từ dữ liệu chấm công, lượt khám & thu ngân thật' })
  generatePayroll(@CurrentUser() user: any, @Body() dto: GeneratePayrollDto) {
    assertStaff(user);
    return this.service.generatePayroll(dto);
  }

  @Patch('payrolls/:id')
  @ApiOperation({ summary: 'Điều chỉnh thưởng/khấu trừ và duyệt chi bảng lương 3P' })
  updatePayroll(
    @CurrentUser() user: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePayrollDto,
  ) {
    assertStaff(user);
    return this.service.updatePayroll(id, dto);
  }

  @Get('crm')
  @ApiOperation({ summary: 'Phân khúc khách hàng thực tế & lịch sử chiến dịch CRM' })
  getCrm(@CurrentUser() user: any) {
    assertStaff(user);
    return this.service.getCrmSegments();
  }

  @Post('crm/campaigns')
  @ApiOperation({ summary: 'Tạo và gửi chiến dịch CRM qua Chat trong app hoặc tạo danh sách chăm sóc' })
  createCampaign(@CurrentUser() user: any, @Body() dto: CreateCrmCampaignDto) {
    assertStaff(user);
    return this.service.createAndLaunchCampaign(user, dto);
  }
}
