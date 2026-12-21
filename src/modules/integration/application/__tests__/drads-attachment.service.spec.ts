import { createHash } from 'crypto';
import { DradsAttachmentService } from '../drads-attachment.service';

const pdf = Buffer.from('%PDF-1.7 phiếu');
const att = {
  kind: 'REPORT_PDF',
  version: 1,
  contentType: 'application/pdf',
  sha256: createHash('sha256').update(pdf).digest('hex'),
  byteSize: pdf.length,
  path: '/api/partner/v1/cases/it1/report.pdf?version=1',
};
const result: any = { version: 1, attachments: [att] };
const eo = { id: 'eo1', orderItemId: 'it1' };

function setup(opts: { exists?: boolean; content?: Buffer } = {}) {
  const queries: Array<[string, unknown[]]> = [];
  const db = {
    query: jest.fn((sql: string, params: unknown[]) => {
      queries.push([sql, params]);
      return Promise.resolve(
        sql.trim().startsWith('SELECT') && opts.exists ? [1] : [],
      );
    }),
  };
  const client = { download: jest.fn().mockResolvedValue(opts.content ?? pdf) };
  const storage = { putPrivateObject: jest.fn().mockResolvedValue('k') };
  const svc = new DradsAttachmentService(
    db as any,
    client as any,
    storage as any,
  );
  return { svc, client, storage, queries };
}

describe('DradsAttachmentService', () => {
  it('tải phiếu, lưu bucket riêng tư, ghi bảng đính kèm', async () => {
    const { svc, client, storage, queries } = setup();
    await expect(svc.syncFromResult(eo, result)).resolves.toBe(1);
    expect(client.download).toHaveBeenCalledWith(att.path);
    expect(storage.putPrivateObject).toHaveBeenCalledWith(
      expect.stringMatching(/^drads-reports\/it1\/v1-/),
      pdf,
      'application/pdf',
    );
    expect(queries[1][0]).toContain(
      'INSERT INTO his.external_order_attachments',
    );
  });

  it('đã có phiên bản này: không tải lại', async () => {
    const { svc, client } = setup({ exists: true });
    await expect(svc.syncFromResult(eo, result)).resolves.toBe(0);
    expect(client.download).not.toHaveBeenCalled();
  });

  it('nội dung không khớp sha256: ném lỗi, không lưu', async () => {
    const { svc, storage } = setup({ content: Buffer.from('%PDF-1.7 giả') });
    await expect(svc.syncFromResult(eo, result)).rejects.toThrow('không khớp');
    expect(storage.putPrivateObject).not.toHaveBeenCalled();
  });

  it('đính kèm không hợp lệ hoặc D-RADS cũ không gửi: bỏ qua', async () => {
    const { svc, client } = setup();
    await expect(svc.syncFromResult(eo, { version: 1 } as any)).resolves.toBe(
      0,
    );
    await expect(
      svc.syncFromResult(eo, {
        version: 1,
        attachments: [{ ...att, path: 'http://x/y' }],
      } as any),
    ).resolves.toBe(0);
    expect(client.download).not.toHaveBeenCalled();
  });
});
