import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../auth/presentation/http/guards/jwt-auth.guard';
import { CurrentUser } from '../../../auth/presentation/http/decorators/current-user.decorator';
import { PATIENT_ROLE_NAME } from '../../../auth/domain/constants/auth.constants';
import { PharmacyService } from '../../application/services/pharmacy.service';
import {
  AdjustBatchDto,
  CreateDispenseDto,
  CreateWarehouseDto,
  ImportBatchDto,
} from '../../application/dtos/pharmacy.dto';

function assertStaff(user: any) {
  if (!user?.sub || user.roleName === PATIENT_ROLE_NAME) {
    throw new ForbiddenException('Chức năng nhà thuốc GPP chỉ dành cho nhân viên');
  }
}

@ApiTags('Pharmacy - Kho dược & Nhà thuốc GPP')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('pharmacy')
export class PharmacyController {
  constructor(private readonly service: PharmacyService) {}

  @Get('warehouses')
  @ApiOperation({ summary: 'Danh sách kho dược / nhà thuốc GPP (tự khởi tạo kho mặc định theo chi nhánh)' })
  listWarehouses(@CurrentUser() user: any, @Query('branchId') branchId?: string) {
    assertStaff(user);
    return this.service.listWarehouses(branchId);
  }

  @Post('warehouses')
  @ApiOperation({ summary: 'Tạo kho dược mới' })
  createWarehouse(@CurrentUser() user: any, @Body() dto: CreateWarehouseDto) {
    assertStaff(user);
    return this.service.createWarehouse(dto);
  }

  @Get('inventory')
  @ApiOperation({ summary: 'Tồn kho theo lô, hạn dùng, cảnh báo cận date & tồn tối thiểu' })
  getInventory(
    @CurrentUser() user: any,
    @Query('warehouseId') warehouseId?: string,
    @Query('branchId') branchId?: string,
  ) {
    assertStaff(user);
    return this.service.getInventory(warehouseId, branchId);
  }

  @Post('imports')
  @ApiOperation({ summary: 'Nhập kho thuốc theo số lô và hạn dùng' })
  importBatch(@CurrentUser() user: any, @Body() dto: ImportBatchDto) {
    assertStaff(user);
    return this.service.importBatch(user.sub, dto);
  }

  @Post('adjustments')
  @ApiOperation({ summary: 'Điều chỉnh / hoàn trả tồn kho lô thuốc' })
  adjustBatch(@CurrentUser() user: any, @Body() dto: AdjustBatchDto) {
    assertStaff(user);
    return this.service.adjustBatch(user.sub, dto);
  }

  @Get('prescriptions/pending')
  @ApiOperation({ summary: 'Danh sách đơn thuốc của bác sĩ và trạng thái cấp phát' })
  listPrescriptions(@CurrentUser() user: any, @Query('branchId') branchId?: string) {
    assertStaff(user);
    return this.service.listPendingPrescriptions(branchId);
  }

  @Post('dispenses')
  @ApiOperation({ summary: 'Cấp phát thuốc theo đơn hoặc xuất quầy (tự động trừ lô FEFO)' })
  dispenseFefo(@CurrentUser() user: any, @Body() dto: CreateDispenseDto) {
    assertStaff(user);
    return this.service.dispenseFefo(user.sub, dto);
  }

  @Get('movements')
  @ApiOperation({ summary: 'Nhật ký xuất – nhập – tồn kho dược' })
  listMovements(@CurrentUser() user: any, @Query('warehouseId') warehouseId?: string) {
    assertStaff(user);
    return this.service.listMovements(warehouseId);
  }

  @Get('dispenses')
  @ApiOperation({ summary: 'Lịch sử phiếu cấp phát thuốc' })
  listDispenses(@CurrentUser() user: any, @Query('branchId') branchId?: string) {
    assertStaff(user);
    return this.service.listDispenses(branchId);
  }
}
