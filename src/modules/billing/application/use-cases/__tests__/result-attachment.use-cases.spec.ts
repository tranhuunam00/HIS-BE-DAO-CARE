import { BadRequestException, NotFoundException } from '@nestjs/common';
import {
  DeleteResultAttachmentUseCase,
  GetResultAttachmentLinkUseCase,
  UploadResultAttachmentUseCase,
} from '../result-attachment.use-cases';
import type { IResultAttachmentRepository, ResultAttachment } from '../../../domain/repositories/result-attachment.repository.interface';

const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(10)]);
const item = { id: 'item-1', orderId: 'ord-1', status: 'COMPLETED', resultStatus: 'COMPLETED', visitId: 'visit-1' };
const stored: ResultAttachment = {
  id: 'att-1',
  orderItemId: 'item-1',
  fileName: 'kq.pdf',
  contentType: 'application/pdf',
  byteSize: pdf.length,
  storageKey: 'cls-results/item-1/x.pdf',
  uploadedBy: 'u1',
  createdAt: new Date('2026-12-23T01:00:00Z'),
};

function setup(overrides: Partial<IResultAttachmentRepository> = {}) {
  const repo: jest.Mocked<IResultAttachmentRepository> = {
    findItem: jest.fn().mockResolvedValue(item),
    findItemById: jest.fn().mockResolvedValue(item),
    listByItem: jest.fn().mockResolvedValue([]),
    listByItems: jest.fn().mockResolvedValue([]),
    findById: jest.fn().mockResolvedValue(stored),
    create: jest.fn(async (input) => ({ ...input, id: 'att-new', createdAt: new Date() })),
    delete: jest.fn().mockResolvedValue(undefined),
    ...overrides,
  } as any;
  const files = {
    putPrivateObject: jest.fn().mockResolvedValue('key'),
    presignedGetUrl: jest.fn().mockResolvedValue('https://minio/signed'),
    removePrivateObject: jest.fn().mockResolvedValue(undefined),
  };
  return { repo, files };
}

describe('Tệp kết quả cận lâm sàng (1.7)', () => {
  it('tải lên: lưu vào bucket riêng tư theo dòng dịch vụ và ghi người tải', async () => {
    const { repo, files } = setup();
    const result = await new UploadResultAttachmentUseCase(repo, files).execute(
      'ord-1',
      'item-1',
      { buffer: pdf, size: pdf.length, mimetype: 'application/pdf', originalname: 'Xét nghiệm.pdf' },
      'u1',
    );
    expect(files.putPrivateObject).toHaveBeenCalledWith(expect.stringMatching(/^cls-results\/item-1\/.+\.pdf$/), pdf, 'application/pdf');
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ fileName: 'Xét nghiệm.pdf', uploadedBy: 'u1' }));
    expect(result).not.toHaveProperty('storageKey');
  });

  it('dịch vụ đã hủy hoặc không thuộc phiếu -> từ chối, không lưu tệp', async () => {
    const cancelled = setup({ findItem: jest.fn().mockResolvedValue({ ...item, status: 'CANCELLED' }) });
    await expect(
      new UploadResultAttachmentUseCase(cancelled.repo, cancelled.files).execute('ord-1', 'item-1', { buffer: pdf, size: 1, mimetype: 'application/pdf' }, null),
    ).rejects.toBeInstanceOf(BadRequestException);
    const missing = setup({ findItem: jest.fn().mockResolvedValue(null) });
    await expect(
      new UploadResultAttachmentUseCase(missing.repo, missing.files).execute('ord-x', 'item-1', { buffer: pdf, size: 1, mimetype: 'application/pdf' }, null),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(cancelled.files.putPrivateObject).not.toHaveBeenCalled();
  });

  it('link xem: đúng lượt khám mới cấp; bệnh nhân chỉ xem khi kết quả đã hoàn tất', async () => {
    const { repo, files } = setup();
    const useCase = new GetResultAttachmentLinkUseCase(repo, files);
    const link = await useCase.execute('item-1', 'att-1', { visitId: 'visit-1', onlyCompleted: true });
    expect(link.url).toBe('https://minio/signed');
    await expect(useCase.execute('item-1', 'att-1', { visitId: 'visit-OTHER' })).rejects.toBeInstanceOf(NotFoundException);
    await expect(useCase.execute('item-OTHER', 'att-1')).rejects.toBeInstanceOf(NotFoundException);

    const pending = setup({ findItemById: jest.fn().mockResolvedValue({ ...item, resultStatus: 'PENDING' }) });
    await expect(
      new GetResultAttachmentLinkUseCase(pending.repo, pending.files).execute('item-1', 'att-1', { onlyCompleted: true }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('gỡ tệp: xoá bản ghi rồi xoá tệp; xoá tệp lỗi không làm hỏng thao tác', async () => {
    const { repo, files } = setup();
    files.removePrivateObject.mockRejectedValue(new Error('minio down'));
    const removed = await new DeleteResultAttachmentUseCase(repo, files).execute('ord-1', 'item-1', 'att-1');
    expect(repo.delete).toHaveBeenCalledWith('att-1');
    expect(removed.id).toBe('att-1');
  });
});
