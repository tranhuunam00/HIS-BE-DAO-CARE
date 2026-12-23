/** Mục 3.2 – khám từ xa: danh mục bệnh được khám từ xa + đồng ý của người bệnh trước khi vào phòng. */

/** Đổi nội dung điều khoản → tăng phiên bản để người bệnh đồng ý lại */
export const TELEHEALTH_CONSENT_VERSION = '2026-12';

/** Một lần đồng ý dùng được trong ngần này giờ (đủ cho gọi lại khi rớt mạng trong buổi) */
export const TELEHEALTH_CONSENT_VALID_HOURS = 24;

export const TELEHEALTH_CONSENT_TERMS: readonly string[] = [
  'Khám từ xa chỉ dùng cho bệnh trong danh mục, không thay thế khám trực tiếp khi bác sĩ thấy cần.',
  'Bác sĩ có thể đề nghị bạn đến phòng khám, làm xét nghiệm hoặc chuyển tuyến nếu chưa đủ thông tin để kết luận.',
  'Trường hợp cấp cứu (khó thở, đau ngực, yếu liệt, co giật, chảy máu nhiều…) hãy gọi 115 hoặc đến cơ sở y tế gần nhất, không dùng khám từ xa.',
  'Cuộc gọi không được ghi hình; tin nhắn, tệp và tóm tắt cuộc khám được lưu vào hồ sơ sức khỏe của bạn.',
  'Bạn xác nhận thông tin cung cấp là đúng và đồng ý để bác sĩ xem hồ sơ sức khỏe của mình trong buổi khám.',
];

export const TELEHEALTH_CONSENT_ERROR_CODE = 'TELEHEALTH_CONSENT_REQUIRED';

export const TELEHEALTH_CONSENT_MESSAGES = {
  REQUIRED: 'Vui lòng chọn lý do khám và đồng ý điều khoản khám từ xa trước khi gọi bác sĩ',
  CONDITION_NOT_ALLOWED: 'Bệnh này chưa nằm trong danh mục được khám từ xa – vui lòng đặt lịch khám tại phòng khám',
  NOT_AGREED: 'Bạn cần đồng ý điều khoản khám từ xa',
  CONDITION_NOT_FOUND: 'Không tìm thấy bệnh trong danh mục',
  CODE_EXISTS: 'Mã bệnh đã có trong danh mục',
  ADMIN_ONLY: 'Chỉ quản trị viên được sửa danh mục bệnh khám từ xa',
} as const;
