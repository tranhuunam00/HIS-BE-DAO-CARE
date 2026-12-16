import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Post,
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
import {
  PUBLIC_THROTTLE,
  SENSITIVE_RATE_LIMIT_DEFAULT,
} from '../../../../../common/constants/throttle.constants';
import {
  PartnerCounterDto,
  PartnerOtpDto,
} from '../../../application/dtos/care.dto';
import { PartnerReferralUseCase } from '../../../application/use-cases/referral.use-cases';
import { StorageService } from '../../../../medical/infrastructure/storage/storage.service';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const OTP_THROTTLE = {
  ttl: SENSITIVE_RATE_LIMIT_DEFAULT.TTL_SECONDS * 1000,
  limit: SENSITIVE_RATE_LIMIT_DEFAULT.MAX,
};

/** Cổng chuyển tuyến đối tác: không đăng nhập, dùng liên kết 72 giờ + OTP người bệnh cung cấp. */
@ApiTags('Care - Cổng bác sĩ đối tác')
@Controller('care/partner/referrals/:token')
@UseGuards(ThrottlerGuard)
@Throttle({ default: PUBLIC_THROTTLE })
@ApiResponse({ status: 404, description: 'Không tìm thấy phiếu' })
@ApiResponse({ status: 410, description: 'Liên kết đã hết hạn' })
export class CarePartnerController {
  constructor(
    private readonly partner: PartnerReferralUseCase,
    private readonly storage: StorageService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'Thông tin phiếu trước khi nhập OTP (không chứa dữ liệu y tế)',
  })
  peek(@Param('token', ParseUUIDPipe) token: string) {
    return this.partner.peek(token);
  }

  @Post('open')
  @Throttle({ default: OTP_THROTTLE })
  @ApiOperation({
    summary: 'Nhập OTP → xem tóm tắt chuyển tuyến (ghi nhật ký truy cập)',
  })
  @ApiResponse({ status: 403, description: 'OTP sai' })
  open(
    @Param('token', ParseUUIDPipe) token: string,
    @Body() dto: PartnerOtpDto,
    @Ip() ip: string,
  ) {
    return this.partner.open(token, dto.otp, ip);
  }

  @Post('counter')
  @Throttle({ default: OTP_THROTTLE })
  @ApiOperation({ summary: 'Gửi kết luận & phác đồ hồi chuyển về D-CARE' })
  @ApiResponse({ status: 403, description: 'OTP sai' })
  counter(
    @Param('token', ParseUUIDPipe) token: string,
    @Body() dto: PartnerCounterDto,
    @Ip() ip: string,
  ) {
    const { otp, ...input } = dto;
    return this.partner.counter(token, otp, input, ip);
  }

  @Post('upload')
  @Throttle({ default: OTP_THROTTLE })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        otp: { type: 'string' },
        file: { type: 'string', format: 'binary' },
      },
    },
  })
  @ApiOperation({
    summary: 'Tải lên kết quả khám / giấy ra viện (PDF, ảnh ≤ 10MB)',
  })
  async upload(
    @Param('token', ParseUUIDPipe) token: string,
    @Body('otp') otp: string,
    @UploadedFile() file: any,
  ) {
    if (!file) throw new BadRequestException('Vui lòng chọn file');
    // Kiểm OTP trước khi lưu file
    await this.partner.peek(token);
    await this.partner.verifyOtp(token, otp);
    const url = await this.storage.uploadFile(file);
    return { url };
  }
}
