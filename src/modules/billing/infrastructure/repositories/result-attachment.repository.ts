import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { OrderItemAttachmentOrmEntity } from '../database/order-item-attachment.entity';
import { OrderItemOrmEntity } from '../database/order-item.entity';
import type {
  IResultAttachmentRepository,
  ResultAttachment,
  ResultAttachmentItemRef,
} from '../../domain/repositories/result-attachment.repository.interface';

const toModel = (e: OrderItemAttachmentOrmEntity): ResultAttachment => ({
  id: e.id,
  orderItemId: e.orderItemId,
  fileName: e.fileName,
  contentType: e.contentType,
  byteSize: e.byteSize,
  storageKey: e.storageKey,
  uploadedBy: e.uploadedBy,
  createdAt: e.createdAt,
});

@Injectable()
export class ResultAttachmentRepository implements IResultAttachmentRepository {
  constructor(
    @InjectRepository(OrderItemAttachmentOrmEntity)
    private readonly attachments: Repository<OrderItemAttachmentOrmEntity>,
    @InjectRepository(OrderItemOrmEntity)
    private readonly items: Repository<OrderItemOrmEntity>,
  ) {}

  async findItem(orderId: string, itemId: string): Promise<ResultAttachmentItemRef | null> {
    const item = await this.items.findOne({ where: { id: itemId, orderId }, relations: { order: true } });
    return item ? this.toRef(item) : null;
  }

  async findItemById(itemId: string): Promise<ResultAttachmentItemRef | null> {
    const item = await this.items.findOne({ where: { id: itemId }, relations: { order: true } });
    return item ? this.toRef(item) : null;
  }

  private toRef(item: OrderItemOrmEntity): ResultAttachmentItemRef {
    return {
      id: item.id,
      orderId: item.orderId,
      status: item.status,
      resultStatus: item.resultStatus,
      visitId: item.order?.visitId,
    };
  }

  async listByItem(itemId: string): Promise<ResultAttachment[]> {
    return (await this.attachments.find({ where: { orderItemId: itemId }, order: { createdAt: 'ASC' } })).map(toModel);
  }

  async listByItems(itemIds: string[]): Promise<ResultAttachment[]> {
    if (itemIds.length === 0) return [];
    return (await this.attachments.find({ where: { orderItemId: In(itemIds) }, order: { createdAt: 'ASC' } })).map(toModel);
  }

  async findById(id: string): Promise<ResultAttachment | null> {
    const row = await this.attachments.findOne({ where: { id } });
    return row ? toModel(row) : null;
  }

  async create(input: Omit<ResultAttachment, 'id' | 'createdAt'>): Promise<ResultAttachment> {
    return toModel(await this.attachments.save(this.attachments.create(input)));
  }

  async delete(id: string): Promise<void> {
    await this.attachments.delete({ id });
  }
}
