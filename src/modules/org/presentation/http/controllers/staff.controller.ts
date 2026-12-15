import { Controller, Get, Post, Put, Patch, Param, Body, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { STAFF_TITLE } from '../../../../../common/constants/workflow.constants';
import { ListStaffUseCase } from '../../../application/use-cases/list-staff.use-case';
import { GetStaffDetailUseCase } from '../../../application/use-cases/get-staff-detail.use-case';
import { CreateStaffUseCase } from '../../../application/use-cases/create-staff.use-case';
import { UpdateStaffUseCase } from '../../../application/use-cases/update-staff.use-case';
import { ToggleStaffStatusUseCase } from '../../../application/use-cases/toggle-staff-status.use-case';
import { UpdateCertificateUseCase } from '../../../application/use-cases/update-certificate.use-case';
import { AssignStaffUseCase } from '../../../application/use-cases/assign-staff.use-case';
import { CreateStaffDto, UpdateStaffDto, UpdatePracticingCertificateDto, AssignStaffDto, StaffResponseDto, PracticingCertificateResponseDto, StaffAssignmentResponseDto, PublicStaffResponseDto, toPublicStaff } from '../../../application/dtos/staff.dto';
import { OptionalJwtAuthGuard } from '../../../../auth/presentation/http/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { PATIENT_ROLE_NAME } from '../../../../auth/domain/constants/auth.constants';

@ApiTags('Staff & HR Management')
@Controller('staff')
export class StaffController {
  constructor(
    private readonly listStaffUseCase: ListStaffUseCase,
    private readonly getStaffDetailUseCase: GetStaffDetailUseCase,
    private readonly createStaffUseCase: CreateStaffUseCase,
    private readonly updateStaffUseCase: UpdateStaffUseCase,
    private readonly toggleStaffStatusUseCase: ToggleStaffStatusUseCase,
    private readonly updateCertificateUseCase: UpdateCertificateUseCase,
    private readonly assignStaffUseCase: AssignStaffUseCase
  ) {}

  @Get()
  @UseGuards(OptionalJwtAuthGuard)
  @ApiOperation({
    summary: 'Tìm kiếm và lấy danh sách hồ sơ nhân sự (Public)',
    description:
      'Khách chưa đăng nhập và tài khoản bệnh nhân chỉ nhận bản công khai (PublicStaffResponseDto: ' +
      'id, fullName, title, academicTitle, degree, avatarUrl, assignments). Nhân viên đăng nhập nhận đầy đủ.',
  })
  @ApiQuery({ name: 'branchId', required: false, description: 'Lọc nhân viên theo ID chi nhánh' })
  @ApiQuery({ name: 'title', required: false, enum: STAFF_TITLE, description: 'Lọc theo chức danh' })
  @ApiQuery({ name: 'isActive', required: false, type: Boolean, description: 'Lọc trạng thái hoạt động' })
  @ApiQuery({ name: 'roomId', required: false, description: 'Lọc bác sĩ được phân công cho phòng khám cụ thể' })
  @ApiQuery({ name: 'specialtyId', required: false, description: 'Lọc bác sĩ theo chuyên khoa phân công' })
  @ApiResponse({ status: 200, type: [StaffResponseDto], description: 'Trả về danh sách hồ sơ (đầy đủ cho nhân viên)' })
  async getAll(
    @CurrentUser() user: { roleName?: string } | undefined,
    @Query('branchId') branchId?: string,
    @Query('title') title?: string,
    @Query('isActive') isActive?: boolean,
    @Query('roomId') roomId?: string,
    @Query('specialtyId') specialtyId?: string,
  ): Promise<StaffResponseDto[] | PublicStaffResponseDto[]> {
    const list = await this.listStaffUseCase.execute({ branchId, title, isActive, roomId, specialtyId });
    const isStaffCaller = !!user && user.roleName !== PATIENT_ROLE_NAME;
    return isStaffCaller ? list : list.map(toPublicStaff);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:read')
  @ApiOperation({ summary: 'Xem chi tiết hồ sơ nhân sự kèm chứng chỉ và phân công' })
  @ApiResponse({ status: 200, type: StaffResponseDto, description: 'Trả về chi tiết hồ sơ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy hồ sơ' })
  async getById(@Param('id') id: string): Promise<StaffResponseDto> {
    return await this.getStaffDetailUseCase.execute(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:write')
  @ApiOperation({ summary: 'Tạo hồ sơ nhân sự mới' })
  @ApiResponse({ status: 201, type: StaffResponseDto, description: 'Tạo thành công' })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 409, description: 'Mã nhân viên, Email hoặc CCCD đã được sử dụng' })
  async create(@Body() dto: CreateStaffDto): Promise<StaffResponseDto> {
    return await this.createStaffUseCase.execute(dto);
  }

  @Put(':id')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:write')
  @ApiOperation({ summary: 'Cập nhật thông tin hồ sơ nhân sự' })
  @ApiResponse({ status: 200, type: StaffResponseDto, description: 'Cập nhật thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy hồ sơ' })
  async update(@Param('id') id: string, @Body() dto: UpdateStaffDto): Promise<StaffResponseDto> {
    return await this.updateStaffUseCase.execute(id, dto);
  }

  @Patch(':id/status')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:write')
  @ApiOperation({ summary: 'Bật/tắt trạng thái hoạt động của nhân sự' })
  @ApiResponse({ status: 200, type: StaffResponseDto, description: 'Cập nhật trạng thái thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy hồ sơ' })
  async toggleStatus(
    @Param('id') id: string,
    @Body('isActive') isActive: boolean
  ): Promise<StaffResponseDto> {
    return await this.toggleStaffStatusUseCase.execute(id, isActive);
  }

  @Put(':id/certificate')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:write')
  @ApiOperation({ summary: 'Cấu hình/Cập nhật Chứng chỉ hành nghề cho nhân sự' })
  @ApiResponse({ status: 200, type: PracticingCertificateResponseDto, description: 'Lưu thông tin thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy nhân sự' })
  async updateCertificate(
    @Param('id') id: string,
    @Body() dto: UpdatePracticingCertificateDto
  ): Promise<PracticingCertificateResponseDto> {
    return await this.updateCertificateUseCase.execute(id, dto);
  }

  @Post(':id/assignments')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @ApiBearerAuth()
  @RequirePermissions('staff:write')
  @ApiOperation({ summary: 'Phân công công tác cho nhân sự vào Chi nhánh & Phòng ban' })
  @ApiResponse({ status: 200, type: StaffAssignmentResponseDto, description: 'Phân công thành công' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy nhân sự, chi nhánh hoặc phòng' })
  async assignStaff(
    @Param('id') id: string,
    @Body() dto: AssignStaffDto
  ): Promise<StaffAssignmentResponseDto> {
    return await this.assignStaffUseCase.execute(id, dto);
  }
}
