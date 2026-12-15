/** Trạng thái bệnh án: nháp (sửa được) -> hoàn tất (chỉ đọc, bệnh nhân xem được). */
export const MEDICAL_RECORD_STATUS = {
  DRAFT: 'DRAFT',
  FINALIZED: 'FINALIZED',
} as const;
export type MedicalRecordStatus = (typeof MEDICAL_RECORD_STATUS)[keyof typeof MEDICAL_RECORD_STATUS];

/** Bệnh án chưa lưu lần nào: GET trả về khung trống với trạng thái này (không ghi DB). */
export const MEDICAL_RECORD_NEW_STATUS = 'NEW';

export const ALLERGEN_TYPE = {
  DRUG: 'DRUG',
  FOOD: 'FOOD',
  OTHER: 'OTHER',
} as const;
export type AllergenType = (typeof ALLERGEN_TYPE)[keyof typeof ALLERGEN_TYPE];

export const ALLERGY_SEVERITY = {
  MILD: 'MILD',
  MODERATE: 'MODERATE',
  SEVERE: 'SEVERE',
} as const;
export type AllergySeverity = (typeof ALLERGY_SEVERITY)[keyof typeof ALLERGY_SEVERITY];

/** Giới hạn độ dài trường văn bản (chống payload quá lớn). */
export const CLINICAL_LIMITS = {
  SHORT_TEXT: 255,
  LONG_TEXT: 10000,
  MAX_DIAGNOSES: 20,
  MAX_PRESCRIPTION_ITEMS: 50,
  MAX_PRESCRIPTION_DAYS: 365,
  MAX_QUANTITY: 10000,
} as const;

export const CLINICAL_MESSAGES = {
  VISIT_NOT_FOUND: 'Không tìm thấy lượt khám',
  PATIENT_NOT_FOUND: 'Không tìm thấy bệnh nhân',
  ALLERGY_NOT_FOUND: 'Không tìm thấy thông tin dị ứng',
  RECORD_NOT_FOUND: 'Lượt khám chưa có bệnh án',
  VISIT_CLOSED: 'Lượt khám đã kết thúc hoặc đã hủy, không thể sửa bệnh án / đơn thuốc',
  RECORD_FINALIZED: 'Bệnh án đã hoàn tất, không thể sửa',
  MULTIPLE_PRIMARY_DIAGNOSES: 'Chỉ được có một chẩn đoán chính',
  PRIMARY_DIAGNOSIS_REQUIRED: 'Cần có một chẩn đoán chính trước khi hoàn tất bệnh án',
  ICD10_NOT_FOUND: 'Mã ICD-10 không tồn tại hoặc đã ngừng sử dụng',
  DIAGNOSIS_NAME_REQUIRED: 'Chẩn đoán không có mã ICD-10 phải có tên chẩn đoán',
  MEDICATION_NOT_FOUND: 'Thuốc không tồn tại hoặc đã ngừng sử dụng',
  MEDICATION_NAME_REQUIRED: 'Thuốc ngoài danh mục phải có tên thuốc',
  ALLERGY_CONFLICT: 'Đơn thuốc có thuốc trùng với dị ứng của bệnh nhân. Ghi lý do nếu vẫn kê.',
  DUPLICATE_MEDICATION: 'Một thuốc chỉ được kê một dòng trong đơn — sửa số lượng/cách dùng ở dòng đã có.',
} as const;
