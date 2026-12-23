import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import type { RequestUser } from '../../../reception/infrastructure/services/patient-access.service';
import { RealtimeService } from '../../application/services/realtime.service';
import { RealtimeGateway } from '../ws/realtime.gateway';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import {
  CreateTelehealthSessionDto,
  EndTelehealthSessionDto,
  OpenConversationDto,
  RegisterPushTokenDto,
  SendMessageDto,
  SubmitConsultationRatingDto,
} from '../../application/dtos/realtime.dto';

@ApiTags('Realtime - Chat, Video WebRTC & Push')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('realtime')
export class RealtimeController {
  constructor(
    private readonly service: RealtimeService,
    private readonly gateway: RealtimeGateway,
  ) {}

  @Get('conversations')
  @ApiOperation({ summary: 'Danh sách hội thoại chăm sóc giữa hộ/người bệnh và điều phối' })
  listConversations(
    @CurrentUser() user: RequestUser,
    @Query('branchId') branchId?: string,
  ) {
    return this.service.listConversations(user, branchId);
  }

  @Post('conversations')
  @ApiOperation({ summary: 'Mở hoặc lấy hội thoại hiện có cho một hồ sơ người bệnh' })
  openConversation(
    @CurrentUser() user: RequestUser,
    @Body() dto: OpenConversationDto,
  ) {
    return this.service.openConversation(user, dto);
  }

  @Get('conversations/:id/messages')
  @ApiOperation({ summary: 'Lịch sử tin nhắn trong một hội thoại' })
  listMessages(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.listMessages(user, id);
  }

  @Post('conversations/:id/messages')
  @ApiOperation({ summary: 'Gửi tin nhắn (REST fallback & đồng bộ socket realtime)' })
  async sendMessage(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SendMessageDto,
  ) {
    const result = await this.service.sendMessage(user, id, dto);
    await this.gateway.broadcastChatMessage(result);
    return result.message;
  }

  @Post('conversations/:id/read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đánh dấu đã đọc tin nhắn trong hội thoại' })
  markRead(
    @CurrentUser() user: RequestUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.markConversationRead(user, id);
  }

  @Get('telehealth/sessions')
  @ApiOperation({ summary: 'Danh sách phiên khám từ xa WebRTC' })
  listSessions(@CurrentUser() user: RequestUser) {
    return this.service.listTelehealthSessions(user);
  }

  @Post('telehealth/sessions')
  @ApiOperation({ summary: 'Tạo phòng khám từ xa WebRTC mới hoặc lấy phòng đang mở theo lịch hẹn' })
  createSession(
    @CurrentUser() user: RequestUser,
    @Body() dto: CreateTelehealthSessionDto,
  ) {
    return this.service.createTelehealthSession(user, dto);
  }

  @Get('telehealth/patient/:patientId')
  @ApiOperation({ summary: 'Lấy hoặc tạo phòng khám từ xa đang hoạt động cho người bệnh' })
  getOrOpenPatientSession(
    @CurrentUser() user: RequestUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.service.getOrOpenPatientSession(user, patientId);
  }

  @Get('telehealth/sessions/:id/transcript')
  @ApiOperation({ summary: 'Lịch sử một cuộc gọi: tin nhắn & tệp trao đổi trong lúc gọi' })
  getSessionTranscript(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.getSessionTranscript(user, id);
  }

  @Patch('telehealth/sessions/:id/end')
  @ApiOperation({ summary: 'Kết thúc phiên khám từ xa và lưu thời lượng + tóm tắt' })
  async endSession(
    @CurrentUser() user: RequestUser & { staffName?: string | null },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EndTelehealthSessionDto,
  ) {
    const session = await this.service.endTelehealthSession(user, id, dto);
    await this.gateway.notifySessionEnded(session, {
      userId: user.sub,
      isPatient: user.roleName === PATIENT_ROLE_NAME,
      name: user.staffName ?? null,
    });
    return session;
  }

  @Get('patients/:patientId/activity')
  @ApiOperation({ summary: 'Lịch sử thông báo & hoạt động của người bệnh: cuộc gọi, kết quả, lịch khám, tin nhắn' })
  getPatientActivity(
    @CurrentUser() user: RequestUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.service.getPatientActivity(user, patientId);
  }

  @Get('ice-servers')
  @ApiOperation({ summary: 'Cấu hình STUN/TURN cho WebRTC (TURN giúp gọi qua 4G/NAT có tiếng & hình)' })
  getIceServers(@CurrentUser() user: RequestUser) {
    return this.service.getIceServers(user);
  }

  @Post('push-tokens')
  @ApiOperation({ summary: 'Đăng ký token Push Notification (Android FCM / Web)' })
  registerPushToken(
    @CurrentUser() user: RequestUser,
    @Body() dto: RegisterPushTokenDto,
  ) {
    return this.service.registerPushToken(user, dto);
  }

  @Get('push-status')
  @ApiOperation({ summary: 'Kiểm tra trạng thái cấu hình Firebase Cloud Messaging trên server' })
  getPushStatus() {
    return this.service.getPushStatus();
  }

  @Post('ratings')
  @ApiOperation({ summary: 'Gửi đánh giá 5 sao sau buổi khám / tư vấn từ xa' })
  submitRating(
    @CurrentUser() user: RequestUser,
    @Body() dto: SubmitConsultationRatingDto,
  ) {
    return this.service.submitRating(user, dto);
  }

  @Get('ratings/visit/:visitId')
  @ApiOperation({ summary: 'Đánh giá đã gửi cho 1 lượt khám (rating = null nếu chưa đánh giá)' })
  @ApiQuery({ name: 'patientId', required: true })
  @ApiResponse({ status: 200, description: '{ visitId, rating, tags, comment, createdAt }' })
  @ApiResponse({ status: 403, description: 'Không có quyền với hồ sơ' })
  @ApiResponse({ status: 404, description: 'Lượt khám không thuộc người bệnh' })
  getVisitRating(
    @CurrentUser() user: RequestUser,
    @Param('visitId', ParseUUIDPipe) visitId: string,
    @Query('patientId', ParseUUIDPipe) patientId: string,
  ) {
    return this.service.getVisitRating(user, patientId, visitId);
  }

  @Get('ratings/summary')
  @ApiOperation({ summary: 'Tổng hợp điểm hài lòng người bệnh (1-5 sao) theo bác sĩ hoặc toàn hệ thống' })
  getRatingSummary(@Query('doctorId') doctorId?: string) {
    return this.service.getRatingSummary(doctorId);
  }
}
