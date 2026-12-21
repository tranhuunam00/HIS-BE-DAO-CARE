import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  PRIVATE_LINK_TTL_SECONDS,
  StorageService,
} from '../../../medical/infrastructure/storage/storage.service';
import {
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
} from '../../../../common/constants/workflow.constants';
import { DRADS_ATTACHMENT_KIND } from '../../../integration/domain/integration.constants';

export interface ReportPdfLink {
  url: string;
  version: number;
  expiresAt: string;
}

/**
 * Phiếu kết quả PDF (D-RADS) của dịch vụ trong lượt khám. Tệp nằm ở bucket riêng tư:
 * chỉ trả link tạm (presigned, 5 phút) SAU KHI controller đã kiểm người xem là chủ lượt khám.
 */
@Injectable()
export class VisitReportDocumentService {
  private readonly logger = new Logger(VisitReportDocumentService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly storage: StorageService,
  ) {}

  /**
   * Các dòng dịch vụ của lượt khám đã có phiếu PDF (kết quả hoàn tất, chưa hủy).
   * Chỉ là cờ hiển thị: lỗi truy vấn (vd DB chưa chạy migration bảng đính kèm) không được
   * làm hỏng danh sách dịch vụ, nên ghi log và coi như chưa có phiếu.
   */
  async itemIdsWithReport(visitId: string): Promise<Set<string>> {
    try {
      return await this.queryItemIdsWithReport(visitId);
    } catch (err) {
      this.logger.warn(
        `Không đọc được phiếu PDF của lượt ${visitId}: ${(err as Error).message}`,
      );
      return new Set();
    }
  }

  private async queryItemIdsWithReport(visitId: string): Promise<Set<string>> {
    const rows: Array<{ id: string }> = await this.dataSource.query(
      `SELECT DISTINCT oi.id
         FROM his.order_items oi
         JOIN his.orders o ON o.id = oi.order_id
         JOIN his.external_orders eo ON eo.order_item_id = oi.id
         JOIN his.external_order_attachments a ON a.external_order_id = eo.id
        WHERE o.visit_id = $1 AND a.kind = $2 AND oi.result_status = $3 AND oi.status <> $4`,
      [
        visitId,
        DRADS_ATTACHMENT_KIND.REPORT_PDF,
        ORDER_ITEM_RESULT_STATUS.COMPLETED,
        ORDER_ITEM_STATUS.CANCELLED,
      ],
    );
    return new Set(rows.map((r) => r.id));
  }

  /** Link tạm tới phiếu PDF bản mới nhất của 1 dòng dịch vụ thuộc đúng lượt khám này. */
  async getReportLink(
    visitId: string,
    orderItemId: string,
    now = new Date(),
  ): Promise<ReportPdfLink> {
    const rows: Array<{ storage_key: string; result_version: number }> =
      await this.dataSource.query(
        `SELECT a.storage_key, a.result_version
         FROM his.order_items oi
         JOIN his.orders o ON o.id = oi.order_id
         JOIN his.external_orders eo ON eo.order_item_id = oi.id
         JOIN his.external_order_attachments a ON a.external_order_id = eo.id
        WHERE o.visit_id = $1 AND oi.id::text = $2 AND a.kind = $3
          AND oi.result_status = $4 AND oi.status <> $5
        ORDER BY a.result_version DESC
        LIMIT 1`,
        [
          visitId,
          orderItemId,
          DRADS_ATTACHMENT_KIND.REPORT_PDF,
          ORDER_ITEM_RESULT_STATUS.COMPLETED,
          ORDER_ITEM_STATUS.CANCELLED,
        ],
      );
    const row = rows[0];
    if (!row)
      throw new NotFoundException('Dịch vụ này chưa có phiếu kết quả PDF');
    const url = await this.storage.presignedGetUrl(
      row.storage_key,
      PRIVATE_LINK_TTL_SECONDS,
    );
    return {
      url,
      version: Number(row.result_version),
      expiresAt: new Date(
        now.getTime() + PRIVATE_LINK_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }
}
