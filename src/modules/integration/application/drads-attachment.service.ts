import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { StorageService } from '../../medical/infrastructure/storage/storage.service';
import {
  DradsClient,
  DradsCaseResult,
} from '../infrastructure/drads/drads.client';
import {
  attachmentStorageKey,
  isAcceptedReportAttachment,
  matchesAttachment,
} from '../domain/attachment';

/**
 * Tải phiếu PDF D-RADS báo trong result_ready về bucket MinIO RIÊNG TƯ của D-CARE,
 * ghi his.external_order_attachments theo phiên bản. Lỗi tải -> ném lỗi để D-RADS gửi lại sự kiện.
 */
@Injectable()
export class DradsAttachmentService {
  private readonly logger = new Logger(DradsAttachmentService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly client: DradsClient,
    private readonly storage: StorageService,
  ) {}

  async syncFromResult(
    externalOrder: { id: string; orderItemId: string },
    result: DradsCaseResult,
  ): Promise<number> {
    let saved = 0;
    for (const a of result.attachments ?? []) {
      if (!isAcceptedReportAttachment(a)) {
        this.logger.warn(
          `Bỏ qua tệp đính kèm không hợp lệ của chỉ định ${externalOrder.orderItemId}`,
        );
        continue;
      }
      const exists: unknown[] = await this.db.query(
        `SELECT 1 FROM his.external_order_attachments
          WHERE external_order_id = $1 AND result_version = $2 AND kind = $3`,
        [externalOrder.id, a.version, a.kind],
      );
      if (exists.length) continue;

      const content = await this.client.download(a.path);
      if (!matchesAttachment(content, a)) {
        throw new Error(
          `Phiếu PDF v${a.version} tải về không khớp sha256/kích thước`,
        );
      }
      const key = attachmentStorageKey(externalOrder.orderItemId, a);
      await this.storage.putPrivateObject(key, content, a.contentType);
      await this.db.query(
        `INSERT INTO his.external_order_attachments
           (external_order_id, result_version, kind, content_type, sha256, byte_size, storage_key)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (external_order_id, result_version, kind) DO NOTHING`,
        [
          externalOrder.id,
          a.version,
          a.kind,
          a.contentType,
          a.sha256,
          a.byteSize,
          key,
        ],
      );
      saved++;
    }
    return saved;
  }
}
