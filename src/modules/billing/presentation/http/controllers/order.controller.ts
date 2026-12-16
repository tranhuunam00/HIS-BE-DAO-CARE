import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards, Req, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import { RequireBranchPermission, BranchPermissionSource } from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { FEATURE_FLAGS, FEATURE_DISABLED_MESSAGES } from '../../../../../common/constants/feature-flags.constants';
import { ListOrdersUseCase } from '../../../application/use-cases/list-orders.use-case';
import { GetOrderByVisitUseCase, EnsureOrderForVisitUseCase } from '../../../application/use-cases/get-order-by-visit.use-case';
import { AddOrderItemUseCase } from '../../../application/use-cases/add-order-item.use-case';
import { UpdateOrderItemUseCase } from '../../../application/use-cases/update-order-item.use-case';
import { DeleteOrderItemUseCase } from '../../../application/use-cases/delete-order-item.use-case';
import { RefundOrderUseCase } from '../../../application/use-cases/refund-order.use-case';
import { AddOrderItemDto, UpdateOrderItemDto, RefundOrderDto, OrderResponseDto } from '../../../application/dtos/order.dto';
import { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { OrderItemOrmEntity } from '../../../infrastructure/database/order-item.entity';
import { AUDIT_LOG_ACTION, AUDIT_LOG_MODULE } from '../../../../auth/domain/constants/auth.constants';
import { CurrentUser } from '../../../../auth/presentation/http/decorators/current-user.decorator';
import { resolveBranchFilter, type BranchScopedUser } from '../../../../auth/application/services/branch-access';

@ApiTags('Billing - Orders')
@Controller('orders')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
export class OrderController {
  constructor(
    private readonly listOrdersUseCase: ListOrdersUseCase,
    private readonly getOrderByVisitUseCase: GetOrderByVisitUseCase,
    private readonly ensureOrderForVisitUseCase: EnsureOrderForVisitUseCase,
    private readonly addOrderItemUseCase: AddOrderItemUseCase,
    private readonly updateOrderItemUseCase: UpdateOrderItemUseCase,
    private readonly deleteOrderItemUseCase: DeleteOrderItemUseCase,
    private readonly refundOrderUseCase: RefundOrderUseCase,
    private readonly createAuditLogUseCase: CreateAuditLogUseCase,
    private readonly dataSource: DataSource,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ORDER_READ)
  @ApiOperation({ summary: 'Lấy danh sách đơn dịch vụ' })
  @ApiQuery({ name: 'status', required: false, description: 'Lọc theo trạng thái' })
  @ApiQuery({ name: 'search', required: false, description: 'Tìm theo mã đơn, mã lượt khám, tên, sđt bệnh nhân' })
  @ApiQuery({
    name: 'branchId',
    required: false,
    description: 'Lọc theo chi nhánh của lượt khám. Bỏ trống => các chi nhánh trong phạm vi tài khoản',
  })
  @ApiResponse({ status: 200, type: [OrderResponseDto] })
  @ApiResponse({ status: 403, description: 'Chi nhánh ngoài phạm vi tài khoản' })
  async getAll(
    @CurrentUser() user: BranchScopedUser,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('branchId') branchId?: string,
  ): Promise<OrderResponseDto[]> {
    const branchIds = await resolveBranchFilter(this.dataSource, user, branchId);
    return await this.listOrdersUseCase.execute({ status, search, branchIds });
  }

  @Get('by-visit/:visitId')
  @RequirePermissions(PERMISSIONS.ORDER_READ)
  @ApiOperation({ summary: 'Lấy đơn dịch vụ của lượt khám (chỉ đọc, đơn được tạo lúc check-in)' })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  @ApiResponse({ status: 404, description: 'Lượt khám chưa có đơn — gọi POST /orders/by-visit/:visitId' })
  async getByVisit(@Param('visitId') visitId: string): Promise<OrderResponseDto> {
    return await this.getOrderByVisitUseCase.execute(visitId);
  }

  @Post('by-visit/:visitId')
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: ['canCheckIn', 'canOrderServices', 'canPerformExam', 'canCollectPayment'], source: BranchPermissionSource.VISIT_PARAM, param: 'visitId' })
  @ApiOperation({ summary: 'Đảm bảo lượt khám có đơn dịch vụ (idempotent, dùng cho lượt khám cũ)' })
  @ApiResponse({ status: 201, type: OrderResponseDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy lượt khám' })
  @ApiResponse({ status: 409, description: 'Lượt khám đã kết thúc/hủy' })
  async ensureByVisit(@Param('visitId') visitId: string): Promise<OrderResponseDto> {
    return await this.ensureOrderForVisitUseCase.execute(visitId);
  }

  @Post(':id/items')
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: ['canOrderServices', 'canCheckIn'], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Thêm dịch vụ vào đơn' })
  @ApiResponse({ status: 201, type: OrderResponseDto })
  async addItem(
    @Param('id') id: string,
    @Body() dto: AddOrderItemDto,
    @Req() req: any,
  ): Promise<OrderResponseDto> {
    const result = await this.addOrderItemUseCase.execute(id, dto);
    const addedItem = result.items?.find(i => i.serviceId === dto.serviceId);
    const serviceName = addedItem?.service?.name || dto.serviceId;
    const patientName = result.patient?.fullName || '';
    const visitCode = result.visit?.visitCode || '';

    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.ADD_SERVICE,
      module: AUDIT_LOG_MODULE.BILLING,
      description: `Đã thêm chỉ định dịch vụ "${serviceName}" cho bệnh nhân "${patientName}" (Mã LK: ${visitCode})`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Patch(':id/items/:itemId')
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: ['canOrderServices', 'canExecuteLaboratory', 'canPerformExam', 'canConcludeExam'], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Cập nhật trạng thái item dịch vụ' })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  async updateItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateOrderItemDto,
    @Req() req: any,
  ): Promise<OrderResponseDto> {
    let serviceName = itemId;
    try {
      const item = await this.dataSource.getRepository(OrderItemOrmEntity).findOne({
        where: { id: itemId },
        relations: { service: true },
      });
      if (item?.service) {
        serviceName = item.service.name;
      }
    } catch {}

    const result = await this.updateOrderItemUseCase.execute(id, itemId, dto);
    const patientName = result.patient?.fullName || '';
    const visitCode = result.visit?.visitCode || '';

    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.UPDATE_SERVICE,
      module: AUDIT_LOG_MODULE.BILLING,
      description: `Cập nhật trạng thái chỉ định "${serviceName}" thành "${dto.status || 'N/A'}" cho bệnh nhân "${patientName}" (Mã LK: ${visitCode})`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Delete(':id/items/:itemId')
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: ['canOrderServices'], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Xóa item dịch vụ chưa thực hiện' })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  async deleteItem(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Req() req: any,
  ): Promise<OrderResponseDto> {
    let serviceName = itemId;
    try {
      const item = await this.dataSource.getRepository(OrderItemOrmEntity).findOne({
        where: { id: itemId },
        relations: { service: true },
      });
      if (item?.service) {
        serviceName = item.service.name;
      }
    } catch {}

    const result = await this.deleteOrderItemUseCase.execute(id, itemId);
    const patientName = result.patient?.fullName || '';
    const visitCode = result.visit?.visitCode || '';

    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.DELETE_SERVICE,
      module: AUDIT_LOG_MODULE.BILLING,
      description: `Xóa chỉ định dịch vụ "${serviceName}" của bệnh nhân "${patientName}" (Mã LK: ${visitCode})`,
      ipAddress: req.ip,
    });
    return result;
  }

  @Post(':id/refund')
  @RequirePermissions(PERMISSIONS.ORDER_REFUND)
  @RequireBranchPermission({ anyOf: ['canRefundPayment'], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({
    summary: '[TẠM TẮT] Hoàn trả & Hủy dịch vụ trong hóa đơn đã thanh toán',
    description: 'Chức năng đang tắt qua FEATURE_FLAGS.REFUND_ENABLED, luôn trả 403.',
    deprecated: true,
  })
  @ApiResponse({ status: 200, type: OrderResponseDto })
  @ApiResponse({ status: 403, description: 'Chức năng hoàn tiền tạm thời bị tắt' })
  async refund(
    @Param('id') id: string,
    @Body() dto: RefundOrderDto,
    @Req() req: any,
  ): Promise<OrderResponseDto> {
    if (!FEATURE_FLAGS.REFUND_ENABLED) {
      throw new ForbiddenException(FEATURE_DISABLED_MESSAGES.REFUND);
    }
    const result = await this.refundOrderUseCase.execute(id, dto);

    const refundedServices = result.items
      ?.filter(i => dto.itemIds.includes(i.id))
      .map(i => i.service?.name || i.serviceId)
      .join(', ') || 'N/A';
    const patientName = result.patient?.fullName || '';
    const visitCode = result.visit?.visitCode || '';

    const user = req.user;
    await this.createAuditLogUseCase.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action: AUDIT_LOG_ACTION.REFUND_SERVICE,
      module: AUDIT_LOG_MODULE.BILLING,
      description: `Hoàn tiền/hủy dịch vụ [${refundedServices}] của bệnh nhân "${patientName}" (Mã LK: ${visitCode}), Mã đơn: ${result.orderCode}`,
      ipAddress: req.ip,
    });

    return result;
  }
}
