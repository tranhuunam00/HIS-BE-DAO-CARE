import { safeDisplayName, validateResultFile } from '../result-attachment.policy';
import { RESULT_ATTACHMENT_LIMITS, RESULT_ATTACHMENT_MESSAGES } from '../../constants/result-attachment.constants';

const pdf = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(20)]);
const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
const file = (buffer: Buffer, mimetype: string) => ({ buffer, size: buffer.length, mimetype });

describe('result-attachment.policy (tệp kết quả CLS)', () => {
  it('nhận PDF/ảnh theo nội dung thật', () => {
    expect(validateResultFile(file(pdf, 'application/pdf'), 0)).toEqual({ ok: true, contentType: 'application/pdf' });
    expect(validateResultFile(file(png, 'image/png'), 0)).toEqual({ ok: true, contentType: 'image/png' });
  });

  it('từ chối tệp đổi đuôi (nội dung không phải PDF/ảnh) và loại không cho phép', () => {
    expect(validateResultFile(file(Buffer.from('<script>alert(1)</script>'), 'application/pdf'), 0)).toEqual({
      ok: false,
      reason: RESULT_ATTACHMENT_MESSAGES.CONTENT_MISMATCH,
    });
    expect(validateResultFile(file(pdf, 'text/html'), 0)).toEqual({ ok: false, reason: RESULT_ATTACHMENT_MESSAGES.TYPE_NOT_ALLOWED });
  });

  it('giới hạn số tệp, dung lượng, tệp rỗng', () => {
    expect(validateResultFile(file(pdf, 'application/pdf'), RESULT_ATTACHMENT_LIMITS.MAX_FILES_PER_ITEM)).toEqual({
      ok: false,
      reason: RESULT_ATTACHMENT_MESSAGES.TOO_MANY,
    });
    expect(validateResultFile({ buffer: pdf, size: RESULT_ATTACHMENT_LIMITS.MAX_BYTES + 1, mimetype: 'application/pdf' }, 0)).toEqual({
      ok: false,
      reason: RESULT_ATTACHMENT_MESSAGES.TOO_LARGE,
    });
    expect(validateResultFile(null, 0)).toEqual({ ok: false, reason: RESULT_ATTACHMENT_MESSAGES.FILE_REQUIRED });
  });

  it('tên hiển thị bỏ đường dẫn, ký tự lạ; giữ tiếng Việt', () => {
    expect(safeDisplayName('C:\\fakepath\\Xét nghiệm <máu>.pdf', 'application/pdf')).toBe('Xét nghiệm máu.pdf');
    expect(safeDisplayName('../../etc/passwd', 'application/pdf')).toBe('passwd');
    expect(safeDisplayName('', 'image/png')).toBe('ket-qua.png');
  });
});
