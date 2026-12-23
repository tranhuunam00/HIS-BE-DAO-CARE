import {
  PATIENT_GENDER,
  STAFF_TITLE,
} from '../../../../common/constants/workflow.constants';

export enum BranchScopeMode {
  ALL = 'ALL',
  SPECIFIC = 'SPECIFIC',
}

export const DEFAULT_FAILED_LOGIN_LIMIT = 15;
export const DEFAULT_LOGIN_TIMEZONE = 'Asia/Ho_Chi_Minh';
export const USERNAME_PATTERN = /^[A-Za-z0-9._-]+$/;
export const PATIENT_ROLE_NAME = 'PATIENT';
export const DEFAULT_STAFF_ROLE_NAME = STAFF_TITLE.DOCTOR;
export const PATIENT_ROLE_DESCRIPTION = 'Patient portal account';
export const AUTH_ROLE_NAME = {
  ADMIN: 'ADMIN',
  DOCTOR: STAFF_TITLE.DOCTOR,
  RECEPTION: 'RECEPTION',
  NURSE: STAFF_TITLE.NURSE,
  TECHNICIAN: STAFF_TITLE.TECHNICIAN,
  PATIENT: PATIENT_ROLE_NAME,
  ACCOUNTANT: 'ACCOUNTANT',
} as const;
export const GOOGLE_TOKEN_INFO_URL = 'https://oauth2.googleapis.com/tokeninfo';
export const GOOGLE_TOKEN_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
export const GOOGLE_CLIENT_ID_ENV_KEYS = [
  'GOOGLE_AUTH_CLIENT_ID',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_MAILER_CLIENT_ID',
];
export const DEFAULT_GOOGLE_PATIENT_DOB = '1900-01-01';
export const DEFAULT_GOOGLE_PATIENT_GENDER = PATIENT_GENDER.OTHER;
export const GOOGLE_PATIENT_PHONE_PREFIX = 'GOOGLE-';
export const EMAIL_PATIENT_PHONE_PREFIX = 'EMAIL-';
export const PATIENT_CODE_PREFIX = 'BN';
export const PASSWORD_HASH_ROUNDS = 10;

export const MANAGED_USER_STATUS = {
  ACTIVE: 'ACTIVE',
  LOCKED: 'LOCKED',
} as const;

export type ManagedUserStatus =
  (typeof MANAGED_USER_STATUS)[keyof typeof MANAGED_USER_STATUS];
export type AuthRoleName = (typeof AUTH_ROLE_NAME)[keyof typeof AUTH_ROLE_NAME];

export const AUDIT_LOG_ACTION = {
  ADD_SERVICE: 'ADD_SERVICE',
  UPDATE_SERVICE: 'UPDATE_SERVICE',
  DELETE_SERVICE: 'DELETE_SERVICE',
  CHECK_IN: 'CHECK_IN',
  UPDATE_VITALS: 'UPDATE_VITALS',
  TRANSFER_ROOM: 'TRANSFER_ROOM',
  CONFIRM_RESULTS_WAIT: 'CONFIRM_RESULTS_WAIT',
  ACCEPT_PATIENT: 'ACCEPT_PATIENT',
  COMPLETE_PATIENT: 'COMPLETE_PATIENT',
  REFUND_SERVICE: 'REFUND_SERVICE',
  CONFIRM_PAYMENT: 'CONFIRM_PAYMENT',
  UPDATE_MEDICAL_RECORD: 'UPDATE_MEDICAL_RECORD',
  FINALIZE_MEDICAL_RECORD: 'FINALIZE_MEDICAL_RECORD',
  UPDATE_PRESCRIPTION: 'UPDATE_PRESCRIPTION',
  UPDATE_CLINICAL_PROFILE: 'UPDATE_CLINICAL_PROFILE',
  ADD_ALLERGY: 'ADD_ALLERGY',
  UPDATE_ALLERGY: 'UPDATE_ALLERGY',
  DELETE_ALLERGY: 'DELETE_ALLERGY',
  CANCEL_APPOINTMENT: 'CANCEL_APPOINTMENT',
  PATIENT_SELF_REGISTER: 'PATIENT_SELF_REGISTER',
  RESET_PASSWORD_BY_EMAIL: 'RESET_PASSWORD_BY_EMAIL',
  CHANGE_OWN_PASSWORD: 'CHANGE_OWN_PASSWORD',
  ADD_RESULT_FILE: 'ADD_RESULT_FILE',
  DELETE_RESULT_FILE: 'DELETE_RESULT_FILE',
} as const;

export const AUDIT_LOG_MODULE = {
  RECEPTION: 'RECEPTION',
  BILLING: 'BILLING',
  AUTH: 'AUTH',
  CLINICAL: 'CLINICAL',
} as const;

export type AuditLogAction = (typeof AUDIT_LOG_ACTION)[keyof typeof AUDIT_LOG_ACTION];
export type AuditLogModule = (typeof AUDIT_LOG_MODULE)[keyof typeof AUDIT_LOG_MODULE];

/** Mã xác thực 6 số gửi qua email (đăng ký, quên mật khẩu). */
export const EMAIL_CODE_PURPOSE = {
  REGISTER: 'REGISTER',
  RESET_PASSWORD: 'RESET_PASSWORD',
} as const;
export type EmailCodePurpose = (typeof EMAIL_CODE_PURPOSE)[keyof typeof EMAIL_CODE_PURPOSE];
export const EMAIL_CODE_LENGTH = 6;
export const EMAIL_CODE_TTL_MINUTES = 10;
export const EMAIL_CODE_RESEND_COOLDOWN_SECONDS = 60;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;
export const EMAIL_CODE_MESSAGES = {
  INVALID: 'Mã xác thực không đúng hoặc đã hết hạn. Vui lòng gửi lại mã.',
  TOO_MANY_ATTEMPTS: 'Nhập sai quá số lần cho phép. Vui lòng gửi lại mã mới.',
  COOLDOWN: 'Vui lòng đợi {s} giây trước khi gửi lại mã.',
  EMAIL_TAKEN: 'Email này đã được dùng cho tài khoản khác. Vui lòng đăng nhập hoặc dùng “Quên mật khẩu”.',
  SEND_FAILED: 'Không gửi được email lúc này. Vui lòng thử lại sau.',
  SENT: 'Nếu email hợp lệ, mã 6 số đã được gửi. Mã có hiệu lực 10 phút.',
  RESET_DONE: 'Đặt lại mật khẩu thành công. Vui lòng đăng nhập bằng mật khẩu mới.',
} as const;

/** Nhân viên không đăng nhập bằng email / Google / mã email: chỉ dùng tên đăng nhập do quản trị cấp. */
export const STAFF_EMAIL_LOGIN_DISABLED_MESSAGE =
  'Tài khoản nhân viên đăng nhập bằng tên đăng nhập được cấp, không dùng email. Quên mật khẩu vui lòng liên hệ quản trị viên.';
