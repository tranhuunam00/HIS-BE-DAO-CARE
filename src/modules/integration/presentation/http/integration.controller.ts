import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExcludeEndpoint,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { PERMISSIONS } from '../../../../common/constants/permission.constants';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../auth/presentation/http/decorators/require-permissions.decorator';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import { DradsIntegrationService } from '../../application/drads-integration.service';
import { IntegrationConfigService } from '../../application/integration-config.service';
import {
  ItemStatesQueryDto,
  MAX_ITEM_STATES,
  UpdateDradsConfigDto,
  UpsertServiceMappingDto,
} from '../../application/integration.dto';

const ORG_READ = 'org:read';
const ORG_WRITE = 'org:write';
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface JwtUser {
  sub: string;
}

/** Bác sĩ mở D-RADS để đọc ca CĐHA; Worklist xem trạng thái/kết quả D-RADS. */
@ApiTags('Integrations - D-RADS')
@ApiBearerAuth()
@Controller('integrations/drads')
export class DradsController {
  constructor(private readonly drads: DradsIntegrationService) {}

  @Post('order-items/:orderItemId/read-session')
  @HttpCode(200)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @ApiOperation({
    summary:
      '[Đọc]: tạo/cập nhật ca trên D-RADS, trả link mở D-RADS dùng 1 lần (chỉ bác sĩ)',
  })
  readSession(
    @CurrentUser() user: JwtUser,
    @Param('orderItemId', ParseUUIDPipe) orderItemId: string,
  ) {
    return this.drads.openReadSession(user.sub, orderItemId);
  }

  @Get('order-items')
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(PERMISSIONS.ORDER_READ)
  @ApiOperation({
    summary:
      'Kết nối có bật cho chi nhánh không + trạng thái D-RADS và kết quả mới nhất của các dòng chỉ định',
  })
  itemStates(@Query() q: ItemStatesQueryDto) {
    const ids = (q.ids ?? '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length > MAX_ITEM_STATES || ids.some((id) => !UUID_RE.test(id))) {
      throw new BadRequestException('Danh sách id không hợp lệ');
    }
    return this.drads.getWorklistStates(ids, q.branchId);
  }

  /** D-RADS gọi về (máy-máy): không JWT, bắt buộc chữ ký HMAC bằng DRADS_WEBHOOK_SECRET. */
  @Post('webhook')
  @HttpCode(200)
  @ApiExcludeEndpoint()
  webhook(@Req() req: RawBodyRequest<Request>) {
    return this.drads.handleWebhook({
      headers: req.headers,
      rawBody: req.rawBody,
      body: req.body,
    });
  }
}

/** Cấu hình kết nối D-RADS (quản trị hệ thống). */
@ApiTags('Integrations - D-RADS')
@ApiBearerAuth()
@Controller('integrations/drads/config')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DradsConfigController {
  constructor(private readonly config: IntegrationConfigService) {}

  @Get()
  @RequirePermissions(ORG_READ)
  get() {
    return this.config.getDradsConfig();
  }

  @Put()
  @RequirePermissions(ORG_WRITE)
  update(@CurrentUser() user: JwtUser, @Body() dto: UpdateDradsConfigDto) {
    return this.config.updateDradsConfig(user.sub, dto);
  }

  @Get('catalog')
  @RequirePermissions(ORG_READ)
  catalog() {
    return this.config.getDradsCatalog();
  }

  @Get('service-mappings')
  @RequirePermissions(ORG_READ)
  mappings() {
    return this.config.listServiceMappings();
  }

  @Put('service-mappings/:serviceId')
  @RequirePermissions(ORG_WRITE)
  upsert(
    @Param('serviceId', ParseUUIDPipe) serviceId: string,
    @Body() dto: UpsertServiceMappingDto,
  ) {
    return this.config.upsertServiceMapping(serviceId, dto);
  }

  @Delete('service-mappings/:serviceId')
  @HttpCode(204)
  @RequirePermissions(ORG_WRITE)
  remove(@Param('serviceId', ParseUUIDPipe) serviceId: string) {
    return this.config.deleteServiceMapping(serviceId);
  }
}
