import { createHash } from 'crypto';
import {
  attachmentStorageKey,
  isAcceptedReportAttachment,
  matchesAttachment,
} from '../../domain/attachment';

const content = Buffer.from('%PDF-1.7 test');
const meta = {
  kind: 'REPORT_PDF',
  version: 2,
  contentType: 'application/pdf',
  sha256: createHash('sha256').update(content).digest('hex'),
  byteSize: content.length,
  path: '/api/partner/v1/cases/abc/report.pdf?version=2',
};

describe('phiếu PDF D-RADS', () => {
  it('nhận phiếu PDF hợp lệ', () => {
    expect(isAcceptedReportAttachment(meta)).toBe(true);
  });

  it('từ chối loại khác, đường dẫn lạ, kích thước bất thường', () => {
    expect(isAcceptedReportAttachment({ ...meta, kind: 'DICOM' })).toBe(false);
    expect(
      isAcceptedReportAttachment({ ...meta, path: 'http://evil/x.pdf' }),
    ).toBe(false);
    expect(
      isAcceptedReportAttachment({
        ...meta,
        path: '/api/partner/v1/cases/../../admin',
      }),
    ).toBe(false);
    expect(isAcceptedReportAttachment({ ...meta, byteSize: 0 })).toBe(false);
    expect(
      isAcceptedReportAttachment({ ...meta, byteSize: 50 * 1024 * 1024 }),
    ).toBe(false);
    expect(isAcceptedReportAttachment({ ...meta, sha256: 'xyz' })).toBe(false);
    expect(isAcceptedReportAttachment(null)).toBe(false);
  });

  it('kiểm nội dung tải về theo sha256 và kích thước', () => {
    expect(matchesAttachment(content, meta)).toBe(true);
    expect(matchesAttachment(Buffer.from('%PDF-1.7 tesT'), meta)).toBe(false);
    expect(matchesAttachment(Buffer.from('%PDF'), meta)).toBe(false);
  });

  it('khoá lưu theo dòng chỉ định + phiên bản', () => {
    expect(attachmentStorageKey('item-1', meta)).toBe(
      `drads-reports/item-1/v2-${meta.sha256.slice(0, 12)}.pdf`,
    );
  });
});
