import { createHash } from 'crypto';
import {
  DRADS_ATTACHMENT_KIND,
  DRADS_PATHS,
  DRADS_REPORT_CONTENT_TYPE,
  DRADS_REPORT_MAX_BYTES,
  DRADS_REPORT_STORAGE_PREFIX,
} from './integration.constants';

export interface ResultAttachmentMeta {
  kind: string;
  version: number;
  contentType: string;
  sha256: string;
  byteSize: number;
  path: string;
}

const SHA256_HEX = /^[0-9a-f]{64}$/;

/** Chỉ nhận phiếu PDF hợp lệ: đúng loại, đường dẫn thuộc cổng đối tác D-RADS, kích thước trong giới hạn. */
export function isAcceptedReportAttachment(
  a: Partial<ResultAttachmentMeta> | null | undefined,
): a is ResultAttachmentMeta {
  return (
    !!a &&
    a.kind === DRADS_ATTACHMENT_KIND.REPORT_PDF &&
    a.contentType === DRADS_REPORT_CONTENT_TYPE &&
    Number.isInteger(a.version) &&
    (a.version as number) > 0 &&
    typeof a.sha256 === 'string' &&
    SHA256_HEX.test(a.sha256) &&
    Number.isInteger(a.byteSize) &&
    (a.byteSize as number) > 0 &&
    (a.byteSize as number) <= DRADS_REPORT_MAX_BYTES &&
    typeof a.path === 'string' &&
    a.path.startsWith(DRADS_PATHS.CASES_PREFIX) &&
    !a.path.includes('..') &&
    !a.path.includes('//')
  );
}

/** Tệp tải về phải đúng kích thước + sha256 D-RADS đã báo (chống sai/tráo nội dung). */
export function matchesAttachment(
  content: Buffer,
  a: ResultAttachmentMeta,
): boolean {
  return (
    content.length === a.byteSize &&
    createHash('sha256').update(content).digest('hex') === a.sha256
  );
}

/** Khoá lưu trong bucket riêng tư: theo dòng chỉ định + phiên bản (không chứa thông tin bệnh nhân). */
export function attachmentStorageKey(
  orderItemId: string,
  a: ResultAttachmentMeta,
): string {
  return `${DRADS_REPORT_STORAGE_PREFIX}/${orderItemId}/v${a.version}-${a.sha256.slice(0, 12)}.pdf`;
}
