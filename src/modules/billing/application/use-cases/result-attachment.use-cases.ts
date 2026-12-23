import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
} from '../../../../common/constants/workflow.constants';
import {
  RESULT_ATTACHMENT_FOLDER,
  RESULT_ATTACHMENT_MESSAGES,
  RESULT_ATTACHMENT_TYPES,
} from '../../domain/constants/result-attachment.constants';
import { safeDisplayName, validateResultFile } from '../../domain/policies/result-attachment.policy';
import {
  IPrivateFileStoreToken,
  IResultAttachmentRepositoryToken,
  type IPrivateFileStore,
  type IResultAttachmentRepository,
  type ResultAttachment,
} from '../../domain/repositories/result-attachment.repository.interface';
import { ResultAttachmentDto, ResultAttachmentLinkDto } from '../dtos/result-attachment.dto';

/** Hạn link xem tệp kết quả (giây) – xin lại link để kiểm quyền mỗi lần mở */
export const RESULT_LINK_TTL_SECONDS = 5 * 60;

export const toResultAttachmentDto = (a: ResultAttachment): ResultAttachmentDto => ({
  id: a.id,
  orderItemId: a.orderItemId,
  fileName: a.fileName,
  contentType: a.contentType,
  byteSize: a.byteSize,
  createdAt: a.createdAt,
});

@Injectable()
export class UploadResultAttachmentUseCase {
  constructor(
    @Inject(IResultAttachmentRepositoryToken) private readonly repository: IResultAttachmentRepository,
    @Inject(IPrivateFileStoreToken) private readonly files: IPrivateFileStore,
  ) {}

  async execute(
    orderId: string,
    itemId: string,
    file: { buffer: Buffer; size: number; mimetype: string; originalname?: string } | null | undefined,
    userId: string | null,
  ): Promise<ResultAttachmentDto> {
    const item = await this.repository.findItem(orderId, itemId);
    if (!item) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.ITEM_NOT_FOUND);
    if (item.status === ORDER_ITEM_STATUS.CANCELLED) throw new BadRequestException(RESULT_ATTACHMENT_MESSAGES.ITEM_CANCELLED);
    const existing = await this.repository.listByItem(itemId);
    const check = validateResultFile(file, existing.length);
    if (!check.ok) throw new BadRequestException(check.reason);

    const key = `${RESULT_ATTACHMENT_FOLDER}/${item.id}/${randomUUID()}.${RESULT_ATTACHMENT_TYPES[check.contentType]}`;
    await this.files.putPrivateObject(key, file!.buffer, check.contentType);
    const saved = await this.repository.create({
      orderItemId: item.id,
      fileName: safeDisplayName(file!.originalname, check.contentType),
      contentType: check.contentType,
      byteSize: file!.buffer.length,
      storageKey: key,
      uploadedBy: userId,
    });
    return toResultAttachmentDto(saved);
  }
}

@Injectable()
export class ListResultAttachmentsUseCase {
  constructor(@Inject(IResultAttachmentRepositoryToken) private readonly repository: IResultAttachmentRepository) {}

  async execute(orderId: string, itemId: string): Promise<ResultAttachmentDto[]> {
    const item = await this.repository.findItem(orderId, itemId);
    if (!item) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.ITEM_NOT_FOUND);
    return (await this.repository.listByItem(itemId)).map(toResultAttachmentDto);
  }
}

@Injectable()
export class GetResultAttachmentLinkUseCase {
  constructor(
    @Inject(IResultAttachmentRepositoryToken) private readonly repository: IResultAttachmentRepository,
    @Inject(IPrivateFileStoreToken) private readonly files: IPrivateFileStore,
  ) {}

  /**
   * Link tạm tới tệp. onlyCompleted: người bệnh chỉ xem tệp khi kết quả đã hoàn tất.
   * Gọi SAU khi đã kiểm người xem có quyền với lượt khám / phiếu chỉ định.
   */
  async execute(
    itemId: string,
    attachmentId: string,
    options: { visitId?: string; orderId?: string; onlyCompleted?: boolean } = {},
    now = new Date(),
  ): Promise<ResultAttachmentLinkDto> {
    const attachment = await this.repository.findById(attachmentId);
    if (!attachment || attachment.orderItemId !== itemId) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    const item = await this.repository.findItemById(itemId);
    if (!item) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    if (options.visitId && item.visitId !== options.visitId) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    if (options.orderId && item.orderId !== options.orderId) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    if (
      options.onlyCompleted &&
      (item.resultStatus !== ORDER_ITEM_RESULT_STATUS.COMPLETED || item.status === ORDER_ITEM_STATUS.CANCELLED)
    ) {
      throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    }
    const url = await this.files.presignedGetUrl(attachment.storageKey, RESULT_LINK_TTL_SECONDS);
    return {
      url,
      fileName: attachment.fileName,
      contentType: attachment.contentType,
      expiresAt: new Date(now.getTime() + RESULT_LINK_TTL_SECONDS * 1000).toISOString(),
    };
  }
}

@Injectable()
export class DeleteResultAttachmentUseCase {
  private readonly logger = new Logger(DeleteResultAttachmentUseCase.name);

  constructor(
    @Inject(IResultAttachmentRepositoryToken) private readonly repository: IResultAttachmentRepository,
    @Inject(IPrivateFileStoreToken) private readonly files: IPrivateFileStore,
  ) {}

  async execute(orderId: string, itemId: string, attachmentId: string): Promise<ResultAttachmentDto> {
    const item = await this.repository.findItem(orderId, itemId);
    const attachment = await this.repository.findById(attachmentId);
    if (!item || !attachment || attachment.orderItemId !== item.id) throw new NotFoundException(RESULT_ATTACHMENT_MESSAGES.NOT_FOUND);
    await this.repository.delete(attachment.id);
    // Xoá bản ghi trước: nếu xoá tệp lỗi thì chỉ còn tệp mồ côi trong bucket riêng tư, không ai mở được
    await this.files.removePrivateObject?.(attachment.storageKey).catch((err) =>
      this.logger.warn(`Không xoá được tệp ${attachment.storageKey}: ${err?.message || err}`),
    );
    return toResultAttachmentDto(attachment);
  }
}
