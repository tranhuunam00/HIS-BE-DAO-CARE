import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { PUBLIC_THROTTLE } from '../../../../../common/constants/throttle.constants';
import { StaffAwareThrottlerGuard } from '../../../../../common/guards/keyed-throttler.guards';
import {
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_MB,
} from '../../../../medical/presentation/http/controllers/upload.controller';
import { StorageService } from '../../../../medical/infrastructure/storage/storage.service';
import { OptionalJwtAuthGuard } from '../../../../auth/presentation/http/guards/optional-jwt-auth.guard';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import type { RequestUser } from '../../../../reception/infrastructure/services/patient-access.service';
import {
  ContentQueryDto,
  ContentResponseDto,
  CreateRegistrationDto,
  CreateSupportRequestDto,
  PackageCatalogResponseDto,
  PartnerQueryDto,
  PartnerResponseDto,
  PublicBranchDto,
  PublicDoctorDto,
  RegistrationReceiptDto,
  SupportReceiptDto,
  WebsiteStatsDto,
} from '../../../application/dtos/website.dto';
import {
  GetContentUseCase,
  GetPackageCatalogUseCase,
  GetSiteSettingsUseCase,
  ListContentsUseCase,
  ListPartnersUseCase,
} from '../../../application/use-cases/catalog.use-cases';
import {
  GetPublicDoctorUseCase,
  GetWebsiteStatsUseCase,
  ListPublicBranchesUseCase,
  ListPublicDoctorsUseCase,
} from '../../../application/use-cases/directory.use-cases';
import {
  CreateRegistrationUseCase,
  CreateSupportRequestUseCase,
} from '../../../application/use-cases/request.use-cases';

/** API công khai cho website/app D-CARE (không cần đăng nhập). */
@ApiTags('Website - Public')
@Controller('website')
@UseGuards(ThrottlerGuard)
@Throttle({ default: PUBLIC_THROTTLE })
export class WebsitePublicController {
  constructor(
    private readonly getCatalog: GetPackageCatalogUseCase,
    private readonly listContents: ListContentsUseCase,
    private readonly getContent: GetContentUseCase,
    private readonly listPartners: ListPartnersUseCase,
    private readonly getSettings: GetSiteSettingsUseCase,
    private readonly listDoctors: ListPublicDoctorsUseCase,
    private readonly getDoctor: GetPublicDoctorUseCase,
    private readonly listBranches: ListPublicBranchesUseCase,
    private readonly getStats: GetWebsiteStatsUseCase,
    private readonly createRegistration: CreateRegistrationUseCase,
    private readonly createSupport: CreateSupportRequestUseCase,
    private readonly storageService: StorageService,
  ) {}

  @Get('packages')
  @ApiOperation({
    summary: 'Gói thành viên đang mở và bảng so sánh quyền lợi (Public)',
  })
  @ApiResponse({ status: 200, type: PackageCatalogResponseDto })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  packages(): Promise<PackageCatalogResponseDto> {
    return this.getCatalog.execute(true);
  }

  @Get('contents')
  @ApiOperation({
    summary:
      'Nội dung đã xuất bản: bài viết, cẩm nang mùa, infographic, hỏi đáp, hướng dẫn, chính sách (Public)',
  })
  @ApiResponse({ status: 200, type: [ContentResponseDto] })
  @ApiResponse({ status: 400, description: 'Tham số lọc không hợp lệ' })
  contents(@Query() query: ContentQueryDto): Promise<ContentResponseDto[]> {
    return this.listContents.execute(query, true);
  }

  @Get('contents/:slug')
  @ApiOperation({ summary: 'Chi tiết nội dung theo slug (Public)' })
  @ApiResponse({ status: 200, type: ContentResponseDto })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy hoặc chưa xuất bản',
  })
  content(@Param('slug') slug: string): Promise<ContentResponseDto> {
    return this.getContent.execute(slug, true);
  }

  @Get('partners')
  @ApiOperation({
    summary:
      'Danh bạ cơ sở y tế / bác sĩ chuyên khoa / nhà thuốc liên kết (Public)',
  })
  @ApiResponse({ status: 200, type: [PartnerResponseDto] })
  partners(@Query() query: PartnerQueryDto): Promise<PartnerResponseDto[]> {
    return this.listPartners.execute(query, true);
  }

  @Get('settings')
  @ApiOperation({
    summary:
      'Thông tin liên hệ, giới thiệu, lịch sử, lãnh đạo, pháp lý (Public)',
  })
  @ApiResponse({
    status: 200,
    description: '{ contact, about, history, leaders, legal }',
  })
  settings(): Promise<Record<string, unknown>> {
    return this.getSettings.execute();
  }

  @Get('doctors')
  @ApiOperation({
    summary:
      'Bác sĩ gia đình: hồ sơ công khai, số hộ đang phụ trách, lịch tuần (Public)',
  })
  @ApiResponse({ status: 200, type: [PublicDoctorDto] })
  doctors(): Promise<PublicDoctorDto[]> {
    return this.listDoctors.execute();
  }

  @Get('doctors/:id')
  @ApiOperation({ summary: 'Chi tiết bác sĩ (Public)' })
  @ApiResponse({ status: 200, type: PublicDoctorDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bác sĩ' })
  doctor(@Param('id', ParseUUIDPipe) id: string): Promise<PublicDoctorDto> {
    return this.getDoctor.execute(id);
  }

  @Get('branches')
  @ApiOperation({
    summary:
      'Chi nhánh đang hoạt động kèm giờ trống hôm nay và tình trạng tiếp nhận (Public)',
  })
  @ApiResponse({ status: 200, type: [PublicBranchDto] })
  branches(): Promise<PublicBranchDto[]> {
    return this.listBranches.execute();
  }

  @Get('stats')
  @ApiOperation({
    summary:
      'Số liệu hệ thống: chi nhánh, tỉnh thành, bác sĩ, hộ gia đình, cơ sở liên kết (Public)',
  })
  @ApiResponse({ status: 200, type: WebsiteStatsDto })
  stats(): Promise<WebsiteStatsDto> {
    return this.getStats.execute();
  }

  @Post('registrations')
  // Xác thực trước để nhân sự không bị giới hạn; khách/bệnh nhân giới hạn theo SENSITIVE_RATE_LIMIT_*
  @UseGuards(OptionalJwtAuthGuard, StaffAwareThrottlerGuard)
  @ApiOperation({
    summary:
      'Đăng ký gói thành viên / yêu cầu tư vấn gói (Public, giới hạn tần suất)',
  })
  @ApiResponse({ status: 201, type: RegistrationReceiptDto })
  @ApiResponse({
    status: 400,
    description: 'Số điện thoại/số thành viên không hợp lệ, bác sĩ đã đủ hộ',
  })
  @ApiResponse({
    status: 404,
    description: 'Không tìm thấy gói/bác sĩ/chi nhánh',
  })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  register(
    @CurrentUser() user: RequestUser | undefined,
    @Body() dto: CreateRegistrationDto,
  ): Promise<RegistrationReceiptDto> {
    return this.createRegistration.execute(dto, user?.sub ?? null);
  }

  @Post('support-requests')
  @UseGuards(OptionalJwtAuthGuard, StaffAwareThrottlerGuard)
  @ApiOperation({
    summary:
      'Gửi yêu cầu hỗ trợ / đăng ký hợp tác / ứng tuyển (Public, giới hạn tần suất)',
  })
  @ApiResponse({ status: 201, type: SupportReceiptDto })
  @ApiResponse({ status: 400, description: 'Dữ liệu không hợp lệ' })
  @ApiResponse({ status: 429, description: 'Gửi quá nhiều yêu cầu' })
  support(
    @CurrentUser() user: RequestUser | undefined,
    @Body() dto: CreateSupportRequestDto,
  ): Promise<SupportReceiptDto> {
    return this.createSupport.execute(dto, user?.sub ?? null);
  }

  @Post('symptom-uploads')
  @UseGuards(OptionalJwtAuthGuard, StaffAwareThrottlerGuard)
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: `Tải ảnh triệu chứng / chỉ số máy đo khi đặt lịch (tối đa ${MAX_UPLOAD_MB}MB)`,
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiResponse({ status: 201, description: '{ url }' })
  async uploadSymptomImage(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn ảnh để tải lên');
    }
    if (!/^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.mimetype || '')) {
      throw new BadRequestException(
        'Chỉ hỗ trợ định dạng ảnh (JPG, PNG, WEBP, HEIC)',
      );
    }
    const url = await this.storageService.uploadFile(file, 'symptoms');
    return { url };
  }
}
