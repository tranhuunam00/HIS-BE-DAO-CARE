import { PATIENT_VISIT_STATUS } from '../../../../common/constants/workflow.constants';

/** Trạng thái lượt khám tính là "đang chờ" tại chi nhánh (đã tiếp đón, chưa vào khám). */
export const WEB_WAITING_STATUSES: readonly string[] = [
  PATIENT_VISIT_STATUS.ADMITTED,
  PATIENT_VISIT_STATUS.WAITING,
  PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM,
];
