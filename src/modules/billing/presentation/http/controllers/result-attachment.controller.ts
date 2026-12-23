import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../../../auth/presentation/http/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../../../auth/presentation/http/guards/permissions.guard';
import { RequirePermissions } from '../../../../auth/presentation/http/decorators/require-permissions.decorator';
import {
  BranchPermissionSource,
  RequireBranchPermission,
} from '../../../../auth/presentation/http/decorators/require-branch-permission.decorator';
import { PERMISSIONS } from '../../../../../common/constants/permission.constants';
import { CreateAuditLogUseCase } from '../../../../auth/application/use-cases/create-audit-log.use-case';
import { AUDIT_LOG_ACTION, AUDIT_LOG_MODULE } from '../../../../auth/domain/constants/auth.constants';
import { RESULT_ATTACHMENT_LIMITS } from '../../../domain/constants/result-attachment.constants';
import { ResultAttachmentDto, ResultAttachmentLinkDto } from '../../../application/dtos/result-attachment.dto';
import {
  DeleteResultAttachmentUseCase,
  GetResultAttachmentLinkUseCase,
  ListResultAttachmentsUseCase,
  UploadResultAttachmentUseCase,
} from '../../../application/use-cases/result-attachment.use-cases';

const RESULT_BRANCH_PERMISSIONS = ['canOrderServices', 'canExecuteLaboratory', 'canPerformExam', 'canConcludeExam'] as const;

@ApiTags('Kết quả cận lâm sàng – tệp đính kèm')
@Controller('orders/:id/items/:itemId/attachments')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@ApiBearerAuth()
@ApiResponse({ status: 401, description: 'Chưa đăng nhập' })
@ApiResponse({ status: 403, description: 'Không có quyền / chi nhánh ngoài phạm vi' })
export class ResultAttachmentController {
  constructor(
    private readonly upload: UploadResultAttachmentUseCase,
    private readonly list: ListResultAttachmentsUseCase,
    private readonly link: GetResultAttachmentLinkUseCase,
    private readonly remove: DeleteResultAttachmentUseCase,
    private readonly audit: CreateAuditLogUseCase,
  ) {}

  @Get()
  @RequirePermissions(PERMISSIONS.ORDER_READ)
  @RequireBranchPermission({ anyOf: [...RESULT_BRANCH_PERMISSIONS], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Danh sách tệp kết quả (PDF/ảnh) của 1 dòng dịch vụ' })
  @ApiResponse({ status: 200, type: [ResultAttachmentDto] })
  @ApiResponse({ status: 404, description: 'Không có dòng dịch vụ trong phiếu' })
  getAll(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
  ): Promise<ResultAttachmentDto[]> {
    return this.list.execute(id, itemId);
  }

  @Post()
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: [...RESULT_BRANCH_PERMISSIONS], source: BranchPermissionSource.ORDER_PARAM })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: RESULT_ATTACHMENT_LIMITS.MAX_BYTES, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({
    summary: 'Đính kèm tệp kết quả (PDF, JPG, PNG, WebP ≤ 20MB; tối đa 10 tệp mỗi dịch vụ)',
    description: 'Tệp lưu ở bucket riêng tư, chỉ xem qua link tạm sau khi kiểm quyền.',
  })
  @ApiResponse({ status: 201, type: ResultAttachmentDto })
  @ApiResponse({ status: 400, description: 'Sai định dạng / quá dung lượng / quá số tệp / dịch vụ đã hủy' })
  @ApiResponse({ status: 404, description: 'Không có dòng dịch vụ trong phiếu' })
  async create(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @UploadedFile() file: any,
    @Req() req: any,
  ): Promise<ResultAttachmentDto> {
    const saved = await this.upload.execute(id, itemId, file, req.user?.sub ?? null);
    await this.writeAudit(req, AUDIT_LOG_ACTION.ADD_RESULT_FILE, `Đính kèm tệp kết quả "${saved.fileName}" vào dịch vụ ${itemId} (đơn ${id})`);
    return saved;
  }

  @Get(':attachmentId/link')
  @RequirePermissions(PERMISSIONS.ORDER_READ)
  @RequireBranchPermission({ anyOf: [...RESULT_BRANCH_PERMISSIONS], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Link xem tệp kết quả (hết hạn sau 5 phút)' })
  @ApiResponse({ status: 200, type: ResultAttachmentLinkDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy tệp' })
  getLink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ): Promise<ResultAttachmentLinkDto> {
    return this.link.execute(itemId, attachmentId, { orderId: id });
  }

  @Delete(':attachmentId')
  @RequirePermissions(PERMISSIONS.ORDER_WRITE)
  @RequireBranchPermission({ anyOf: [...RESULT_BRANCH_PERMISSIONS], source: BranchPermissionSource.ORDER_PARAM })
  @ApiOperation({ summary: 'Gỡ tệp kết quả đính kèm' })
  @ApiResponse({ status: 200, type: ResultAttachmentDto })
  @ApiResponse({ status: 404, description: 'Không tìm thấy tệp' })
  async delete(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('itemId', ParseUUIDPipe) itemId: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
    @Req() req: any,
  ): Promise<ResultAttachmentDto> {
    const removed = await this.remove.execute(id, itemId, attachmentId);
    await this.writeAudit(req, AUDIT_LOG_ACTION.DELETE_RESULT_FILE, `Gỡ tệp kết quả "${removed.fileName}" khỏi dịch vụ ${itemId} (đơn ${id})`);
    return removed;
  }

  private writeAudit(req: any, action: string, description: string) {
    const user = req.user;
    return this.audit.execute({
      userId: user?.sub,
      userName: user?.staffName || user?.username || user?.email,
      userRole: user?.roleName || 'N/A',
      action,
      module: AUDIT_LOG_MODULE.BILLING,
      description,
      ipAddress: req.ip,
    });
  }
}
