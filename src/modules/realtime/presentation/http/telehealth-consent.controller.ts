import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import type { RequestUser } from '../../../reception/infrastructure/services/patient-access.service';
import { TelehealthConsentService } from '../../application/services/telehealth-consent.service';
import {
  CreateTelehealthConsentDto,
  TelehealthConditionDto,
  TelehealthConsentDto,
  TelehealthConsentStatusDto,
  TelehealthTermsDto,
  UpsertTelehealthConditionDto,
} from '../../application/dtos/telehealth-consent.dto';

/** Mục 3.2: danh mục bệnh khám từ xa + đồng ý của người bệnh trước khi gọi bác sĩ. */
@ApiTags('Realtime - Khám từ xa: danh mục & đồng ý')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('realtime/telehealth')
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
export class TelehealthConsentController {
  constructor(private readonly service: TelehealthConsentService) {}

  @Get('terms')
  @ApiOperation({ summary: 'Điều khoản khám từ xa + danh mục bệnh đang cho phép' })
  @ApiResponse({ status: 200, type: TelehealthTermsDto })
  getTerms(): Promise<TelehealthTermsDto> {
    return this.service.getTerms();
  }

  @Get('conditions')
  @ApiOperation({ summary: 'Toàn bộ danh mục bệnh khám từ xa (gồm mục đã tắt) – trang quản trị' })
  @ApiResponse({ status: 200, type: [TelehealthConditionDto] })
  listConditions(): Promise<TelehealthConditionDto[]> {
    return this.service.listAll();
  }

  @Post('conditions')
  @ApiOperation({ summary: 'Thêm bệnh vào danh mục khám từ xa (quản trị viên)' })
  @ApiResponse({ status: 201, type: TelehealthConditionDto })
  @ApiResponse({ status: 403, description: 'Không phải quản trị viên' })
  @ApiResponse({ status: 409, description: 'Trùng mã' })
  createCondition(@CurrentUser() user: RequestUser, @Body() dto: UpsertTelehealthConditionDto): Promise<TelehealthConditionDto> {
    return this.service.createCondition(user, dto);
  }

  @Patch('conditions/:id')
  @ApiOperation({ summary: 'Sửa / bật / tắt bệnh trong danh mục (quản trị viên)' })
  @ApiResponse({ status: 200, type: TelehealthConditionDto })
  @ApiResponse({ status: 403, description: 'Không phải quản trị viên' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy' })
  @ApiResponse({ status: 409, description: 'Trùng mã' })
  updateCondition(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpsertTelehealthConditionDto,
  ): Promise<TelehealthConditionDto> {
    return this.service.updateCondition(user, id, dto);
  }

  @Post('consents')
  @ApiOperation({ summary: 'Người bệnh chọn lý do khám và đồng ý điều khoản (hiệu lực 24 giờ)' })
  @ApiResponse({ status: 201, type: TelehealthConsentDto })
  @ApiResponse({ status: 400, description: 'Chưa đồng ý / bệnh ngoài danh mục' })
  @ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ' })
  createConsent(@CurrentUser() user: RequestUser, @Body() dto: CreateTelehealthConsentDto): Promise<TelehealthConsentDto> {
    return this.service.createConsent(user, dto);
  }

  @Get('consents/status')
  @ApiOperation({ summary: 'Người bệnh đã có đồng ý khám từ xa còn hiệu lực chưa' })
  @ApiQuery({ name: 'patientId', required: true })
  @ApiResponse({ status: 200, type: TelehealthConsentStatusDto })
  @ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ' })
  getStatus(
    @CurrentUser() user: RequestUser,
    @Query('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<TelehealthConsentStatusDto> {
    return this.service.getStatus(user, patientId);
  }
}
