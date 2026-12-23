/** Tệp kết quả cận lâm sàng (PDF/ảnh) gắn vào dòng dịch vụ – mục 1.7. */
export const RESULT_ATTACHMENT_LIMITS = {
  MAX_FILES_PER_ITEM: 10,
  MAX_BYTES: 20 * 1024 * 1024,
  MAX_FILE_NAME_LENGTH: 200,
} as const;

/** Thư mục trong bucket riêng tư */
export const RESULT_ATTACHMENT_FOLDER = 'cls-results';

export const RESULT_ATTACHMENT_TYPES = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;
export type ResultAttachmentContentType = keyof typeof RESULT_ATTACHMENT_TYPES;

export const RESULT_ATTACHMENT_MESSAGES = {
  FILE_REQUIRED: 'Vui lòng chọn tệp kết quả',
  TYPE_NOT_ALLOWED: 'Chỉ nhận tệp PDF hoặc ảnh (JPG, PNG, WebP)',
  CONTENT_MISMATCH: 'Nội dung tệp không đúng định dạng PDF/ảnh',
  TOO_LARGE: `Tệp vượt quá ${RESULT_ATTACHMENT_LIMITS.MAX_BYTES / 1024 / 1024}MB`,
  TOO_MANY: `Mỗi dịch vụ đính kèm tối đa ${RESULT_ATTACHMENT_LIMITS.MAX_FILES_PER_ITEM} tệp`,
  ITEM_NOT_FOUND: 'Không tìm thấy dịch vụ trong phiếu chỉ định',
  ITEM_CANCELLED: 'Dịch vụ đã hủy, không đính kèm kết quả được',
  NOT_FOUND: 'Không tìm thấy tệp kết quả',
} as const;
