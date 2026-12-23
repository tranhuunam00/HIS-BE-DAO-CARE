import {
  RESULT_ATTACHMENT_LIMITS,
  RESULT_ATTACHMENT_MESSAGES,
  RESULT_ATTACHMENT_TYPES,
  type ResultAttachmentContentType,
} from '../constants/result-attachment.constants';

/** Chữ ký đầu tệp: không tin mimetype trình duyệt gửi lên. */
function sniff(buffer: Buffer): ResultAttachmentContentType | null {
  if (buffer.length >= 4 && buffer.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buffer.length >= 12 && buffer.subarray(0, 4).toString('latin1') === 'RIFF' && buffer.subarray(8, 12).toString('latin1') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** Kiểm tệp tải lên. Trả loại tệp thật (theo nội dung) hoặc lý do từ chối. */
export function validateResultFile(
  file: { buffer: Buffer; size: number; mimetype: string } | null | undefined,
  existingCount: number,
): { ok: true; contentType: ResultAttachmentContentType } | { ok: false; reason: string } {
  if (!file?.buffer?.length) return { ok: false, reason: RESULT_ATTACHMENT_MESSAGES.FILE_REQUIRED };
  if (existingCount >= RESULT_ATTACHMENT_LIMITS.MAX_FILES_PER_ITEM) return { ok: false, reason: RESULT_ATTACHMENT_MESSAGES.TOO_MANY };
  if (file.size > RESULT_ATTACHMENT_LIMITS.MAX_BYTES || file.buffer.length > RESULT_ATTACHMENT_LIMITS.MAX_BYTES) {
    return { ok: false, reason: RESULT_ATTACHMENT_MESSAGES.TOO_LARGE };
  }
  if (!(file.mimetype in RESULT_ATTACHMENT_TYPES)) return { ok: false, reason: RESULT_ATTACHMENT_MESSAGES.TYPE_NOT_ALLOWED };
  const actual = sniff(file.buffer);
  if (!actual) return { ok: false, reason: RESULT_ATTACHMENT_MESSAGES.CONTENT_MISMATCH };
  return { ok: true, contentType: actual };
}

/** Tên hiển thị an toàn: bỏ đường dẫn, ký tự điều khiển; giữ tiếng Việt. */
export function safeDisplayName(originalName: string | null | undefined, contentType: ResultAttachmentContentType): string {
  const base = String(originalName || '').split(/[\\/]/).pop() || '';
  // eslint-disable-next-line no-control-regex
  const cleaned = base.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '').trim();
  const name = cleaned || `ket-qua.${RESULT_ATTACHMENT_TYPES[contentType]}`;
  return name.slice(0, RESULT_ATTACHMENT_LIMITS.MAX_FILE_NAME_LENGTH);
}
