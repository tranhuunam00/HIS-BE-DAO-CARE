/**
 * Cờ bật/tắt tính năng ở tầng nghiệp vụ.
 * REFUND_ENABLED: tạm tắt chức năng hoàn tiền theo yêu cầu vận hành (15/12/2026).
 * Code hoàn tiền vẫn được giữ nguyên để bật lại khi quy trình được duyệt.
 */
export const FEATURE_FLAGS = {
  REFUND_ENABLED: false,
} as const;

export const FEATURE_DISABLED_MESSAGES = {
  REFUND: 'Chức năng hoàn tiền tạm thời đã bị tắt. Vui lòng liên hệ quản trị viên.',
} as const;
