import { NotFoundException } from '@nestjs/common';
import { VisitReportDocumentService } from '../visit-report-document.service';

function setup(rows: unknown[]) {
  const dataSource = { query: jest.fn().mockResolvedValue(rows) };
  const storage = {
    presignedGetUrl: jest
      .fn()
      .mockResolvedValue('https://minio/signed?X-Amz-Expires=300'),
  };
  return {
    svc: new VisitReportDocumentService(dataSource as any, storage as any),
    dataSource,
    storage,
  };
}

describe('VisitReportDocumentService', () => {
  it('trả link tạm 5 phút tới bản mới nhất, lọc đúng lượt khám + dòng dịch vụ', async () => {
    const { svc, dataSource, storage } = setup([
      { storage_key: 'drads-reports/it1/v2-abc.pdf', result_version: 2 },
    ]);
    const now = new Date('2026-12-21T08:00:00.000Z');
    const link = await svc.getReportLink('visit-1', 'it1', now);
    expect(link).toEqual({
      url: 'https://minio/signed?X-Amz-Expires=300',
      version: 2,
      expiresAt: '2026-12-21T08:05:00.000Z',
    });
    expect(storage.presignedGetUrl).toHaveBeenCalledWith(
      'drads-reports/it1/v2-abc.pdf',
      300,
    );
    expect(dataSource.query.mock.calls[0][1].slice(0, 3)).toEqual([
      'visit-1',
      'it1',
      'REPORT_PDF',
    ]);
  });

  it('dòng không thuộc lượt khám / chưa có phiếu: 404, không cấp link', async () => {
    const { svc, storage } = setup([]);
    await expect(
      svc.getReportLink('visit-1', 'it-khac'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.presignedGetUrl).not.toHaveBeenCalled();
  });

  it('đánh dấu dòng có phiếu', async () => {
    const { svc } = setup([{ id: 'it1' }]);
    expect((await svc.itemIdsWithReport('visit-1')).has('it1')).toBe(true);
  });
  it('lỗi truy vấn (DB thiếu bảng đính kèm) không làm hỏng danh sách dịch vụ', async () => {
    const { svc, dataSource } = setup([]);
    dataSource.query.mockRejectedValueOnce(
      new Error('relation "his.external_order_attachments" does not exist'),
    );
    expect((await svc.itemIdsWithReport('visit-1')).size).toBe(0);
  });
});
