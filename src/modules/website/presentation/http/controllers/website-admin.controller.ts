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
  Put,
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
import type { RequestUser } from '../../../../reception/infrastructure/services/patient-access.service';
import {
  BenefitResponseDto,
  BranchProfileResponseDto,
  ContentQueryDto,
  ContentResponseDto,
  PackageCatalogResponseDto,
  PackageResponseDto,
  PartnerQueryDto,
  PartnerResponseDto,
  RegistrationQueryDto,
  RegistrationResponseDto,
  StaffProfileResponseDto,
  SupportQueryDto,
  SupportResponseDto,
  UpdateRegistrationDto,
  UpdateSettingDto,
  UpdateSupportRequestDto,
  UpsertBenefitDto,
  UpsertBranchProfileDto,
  UpsertContentDto,
  UpsertPackageDto,
  UpsertPartnerDto,
  UpsertStaffProfileDto,
} from '../../../application/dtos/website.dto';
import {
  DeleteBenefitUseCase,
  DeleteContentUseCase,
  DeletePartnerUseCase,
  GetContentUseCase,
  GetPackageCatalogUseCase,
  GetSiteSettingsUseCase,
  ListBranchProfilesUseCase,
  ListContentsUseCase,
  ListPartnersUseCase,
  ListStaffProfilesUseCase,
  UpdateSiteSettingUseCase,
  UpsertBenefitUseCase,
  UpsertBranchProfileUseCase,
  UpsertContentUseCase,
  UpsertPackageUseCase,
  UpsertPartnerUseCase,
  UpsertStaffProfileUseCase,
} from '../../../application/use-cases/catalog.use-cases';
import {
  ListRegistrationsUseCase,
  ListSupportRequestsUseCase,
  UpdateRegistrationUseCase,
  UpdateSupportRequestUseCase,
} from '../../../application/use-cases/request.use-cases';

const NO_CONTENT = 204;

/** Quản trị nội dung website (D-CARE Pro). */
@ApiTags('Website - Admin')
@ApiBearerAuth()
@Controller('website/admin')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền' })
export class WebsiteAdminController {
  constructor(
    private readonly getCatalog: GetPackageCatalogUseCase,
    private readonly upsertPackage: UpsertPackageUseCase,
    private readonly upsertBenefit: UpsertBenefitUseCase,
    private readonly deleteBenefit: DeleteBenefitUseCase,
    private readonly listContents: ListContentsUseCase,
    private readonly getContent: GetContentUseCase,
    private readonly upsertContent: UpsertContentUseCase,
    private readonly deleteContent: DeleteContentUseCase,
    private readonly listPartners: ListPartnersUseCase,
    private readonly upsertPartner: UpsertPartnerUseCase,
    private readonly deletePartner: DeletePartnerUseCase,
    private readonly getSettings: GetSiteSettingsUseCase,
    private readonly updateSetting: UpdateSiteSettingUseCase,
    private readonly listStaffProfiles: ListStaffProfilesUseCase,
    private readonly upsertStaffProfile: UpsertStaffProfileUseCase,
    private readonly listBranchProfiles: ListBranchProfilesUseCase,
    private readonly upsertBranchProfile: UpsertBranchProfileUseCase,
    private readonly listRegistrations: ListRegistrationsUseCase,
    private readonly updateRegistration: UpdateRegistrationUseCase,
    private readonly listSupport: ListSupportRequestsUseCase,
    private readonly updateSupport: UpdateSupportRequestUseCase,
  ) {}

  // ── Gói & quyền lợi
  @Get('packages')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Tất cả gói và quyền lợi (kể cả đang ẩn)' })
  @ApiResponse({ status: 200, type: PackageCatalogResponseDto })
  packages() {
    return this.getCatalog.execute(false);
  }

  @Post('packages')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Tạo gói thành viên' })
  @ApiResponse({ status: 201, type: PackageResponseDto })
  @ApiResponse({ status: 409, description: 'Mã gói đã tồn tại' })
  createPackage(@Body() dto: UpsertPackageDto) {
    return this.upsertPackage.execute(null, dto);
  }

  @Put('packages/:id')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({
    summary: 'Cập nhật gói thành viên (giá, quyền lợi, ẩn/hiện)',
  })
  @ApiResponse({ status: 200, type: PackageResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy gói' })
  updatePackage(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertPackageDto,
  ) {
    return this.upsertPackage.execute(id, dto);
  }

  @Post('benefits')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Thêm dòng so sánh quyền lợi' })
  @ApiResponse({ status: 201, type: BenefitResponseDto })
  createBenefit(@Body() dto: UpsertBenefitDto) {
    return this.upsertBenefit.execute(null, dto);
  }

  @Put('benefits/:id')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Sửa dòng so sánh quyền lợi' })
  @ApiResponse({ status: 200, type: BenefitResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  updateBenefit(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertBenefitDto,
  ) {
    return this.upsertBenefit.execute(id, dto);
  }

  @Delete('benefits/:id')
  @HttpCode(NO_CONTENT)
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Xóa dòng so sánh quyền lợi' })
  @ApiResponse({ status: 204, description: 'Đã xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  removeBenefit(@Param('id', ParseUUIDPipe) id: string) {
    return this.deleteBenefit.execute(id);
  }

  // ── Nội dung
  @Get('contents')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Tất cả nội dung (kể cả bản nháp)' })
  @ApiResponse({ status: 200, type: [ContentResponseDto] })
  contents(@Query() query: ContentQueryDto) {
    return this.listContents.execute(query, false);
  }

  @Get('contents/:id')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Chi tiết nội dung theo id' })
  @ApiResponse({ status: 200, type: ContentResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  content(@Param('id', ParseUUIDPipe) id: string) {
    return this.getContent.execute(id, false);
  }

  @Post('contents')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Tạo nội dung' })
  @ApiResponse({ status: 201, type: ContentResponseDto })
  @ApiResponse({ status: 409, description: 'Slug đã dùng' })
  createContent(@Body() dto: UpsertContentDto) {
    return this.upsertContent.execute(null, dto);
  }

  @Put('contents/:id')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Sửa nội dung' })
  @ApiResponse({ status: 200, type: ContentResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  @ApiResponse({ status: 409, description: 'Slug đã dùng' })
  updateContent(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertContentDto,
  ) {
    return this.upsertContent.execute(id, dto);
  }

  @Delete('contents/:id')
  @HttpCode(NO_CONTENT)
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Xóa nội dung' })
  @ApiResponse({ status: 204, description: 'Đã xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  removeContent(@Param('id', ParseUUIDPipe) id: string) {
    return this.deleteContent.execute(id);
  }

  // ── Cơ sở liên kết
  @Get('partners')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Tất cả cơ sở liên kết' })
  @ApiResponse({ status: 200, type: [PartnerResponseDto] })
  partners(@Query() query: PartnerQueryDto) {
    return this.listPartners.execute(query, false);
  }

  @Post('partners')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Thêm cơ sở liên kết' })
  @ApiResponse({ status: 201, type: PartnerResponseDto })
  createPartner(@Body() dto: UpsertPartnerDto) {
    return this.upsertPartner.execute(null, dto);
  }

  @Put('partners/:id')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Sửa cơ sở liên kết' })
  @ApiResponse({ status: 200, type: PartnerResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  updatePartner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertPartnerDto,
  ) {
    return this.upsertPartner.execute(id, dto);
  }

  @Delete('partners/:id')
  @HttpCode(NO_CONTENT)
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Xóa cơ sở liên kết' })
  @ApiResponse({ status: 204, description: 'Đã xóa' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  removePartner(@Param('id', ParseUUIDPipe) id: string) {
    return this.deletePartner.execute(id);
  }

  // ── Cấu hình
  @Get('settings')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Cấu hình website' })
  @ApiResponse({
    status: 200,
    description: '{ contact, about, history, leaders, legal }',
  })
  settings() {
    return this.getSettings.execute();
  }

  @Put('settings/:key')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({
    summary:
      'Cập nhật một khóa cấu hình (contact | about | history | leaders | legal)',
  })
  @ApiResponse({ status: 200, description: 'Giá trị đã lưu' })
  @ApiResponse({ status: 400, description: 'Khóa không hợp lệ' })
  saveSetting(
    @Param('key') key: string,
    @Body() dto: UpdateSettingDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.updateSetting.execute(key, dto.value, user?.sub ?? null);
  }

  // ── Hồ sơ công khai bác sĩ / chi nhánh
  @Get('staff-profiles')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Hồ sơ công khai của nhân viên' })
  @ApiResponse({ status: 200, type: [StaffProfileResponseDto] })
  staffProfiles() {
    return this.listStaffProfiles.execute();
  }

  @Put('staff-profiles/:staffId')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({
    summary:
      'Cập nhật hồ sơ công khai (tiểu sử, ngôn ngữ, thế mạnh, năm hành nghề, sức chứa hộ)',
  })
  @ApiResponse({ status: 200, type: StaffProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy nhân viên' })
  saveStaffProfile(
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: UpsertStaffProfileDto,
  ) {
    return this.upsertStaffProfile.execute(staffId, dto);
  }

  @Get('branch-profiles')
  @RequirePermissions(PERMISSIONS.WEBSITE_READ)
  @ApiOperation({ summary: 'Thông tin công khai của chi nhánh' })
  @ApiResponse({ status: 200, type: [BranchProfileResponseDto] })
  branchProfiles() {
    return this.listBranchProfiles.execute();
  }

  @Put('branch-profiles/:branchId')
  @RequirePermissions(PERMISSIONS.WEBSITE_WRITE)
  @ApiOperation({ summary: 'Cập nhật vùng, địa bàn phục vụ, toạ độ chi nhánh' })
  @ApiResponse({ status: 200, type: BranchProfileResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy chi nhánh' })
  saveBranchProfile(
    @Param('branchId', ParseUUIDPipe) branchId: string,
    @Body() dto: UpsertBranchProfileDto,
  ) {
    return this.upsertBranchProfile.execute(branchId, dto);
  }

  // ── Đăng ký gói
  @Get('registrations')
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_READ)
  @ApiOperation({ summary: 'Danh sách đăng ký gói' })
  @ApiResponse({ status: 200, type: [RegistrationResponseDto] })
  registrations(@Query() query: RegistrationQueryDto) {
    return this.listRegistrations.execute(query);
  }

  @Patch('registrations/:id')
  @RequirePermissions(PERMISSIONS.MEMBERSHIP_WRITE)
  @ApiOperation({
    summary: 'Xử lý đăng ký gói: đổi trạng thái, gán bác sĩ/chi nhánh, ghi chú',
  })
  @ApiResponse({ status: 200, type: RegistrationResponseDto })
  @ApiResponse({ status: 400, description: 'Bác sĩ đã đủ hộ' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  patchRegistration(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRegistrationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.updateRegistration.execute(id, dto, user?.sub ?? null);
  }

  // ── Yêu cầu hỗ trợ
  @Get('support-requests')
  @RequirePermissions(PERMISSIONS.SUPPORT_READ)
  @ApiOperation({ summary: 'Danh sách yêu cầu hỗ trợ' })
  @ApiResponse({ status: 200, type: [SupportResponseDto] })
  supportRequests(@Query() query: SupportQueryDto) {
    return this.listSupport.execute(query);
  }

  @Patch('support-requests/:id')
  @RequirePermissions(PERMISSIONS.SUPPORT_WRITE)
  @ApiOperation({ summary: 'Xử lý yêu cầu hỗ trợ' })
  @ApiResponse({ status: 200, type: SupportResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  patchSupport(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSupportRequestDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.updateSupport.execute(id, dto, user?.sub ?? null);
  }
}
