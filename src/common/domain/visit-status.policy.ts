import {
  LEGACY_VISIT_STATUSES,
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
  PATIENT_VISIT_STATUS,
  VISIT_TERMINAL_STATUSES,
  VISIT_TRANSFER_TARGET_STATUSES,
} from '../constants/workflow.constants';

/** Dữ liệu tối thiểu của một dòng dịch vụ để xét luật chuyển trạng thái. */
export interface WorkflowOrderItem {
  status: string;
  isPaid?: boolean | null;
  resultStatus?: string | null;
  service?: { category?: string | null } | null;
}

/** Dịch vụ khám lâm sàng (tiền khám): bác sĩ đóng mục này khi kết luận, không do phòng CLS thực hiện. */
export const isClinicalExamItem = (item: WorkflowOrderItem): boolean => item.service?.category === 'EXAMINATION';

export const isActiveItem = (item: WorkflowOrderItem): boolean => item.status !== ORDER_ITEM_STATUS.CANCELLED;

/** Dịch vụ còn hiệu lực nhưng chưa thu tiền. */
export const hasUnpaidActiveItems = (items: WorkflowOrderItem[] = []): boolean =>
  items.some((item) => isActiveItem(item) && !item.isPaid);

/** Dịch vụ đã xong hẳn: hoàn thành và không còn chờ kết quả (hoặc đã hủy). */
export const isItemFinished = (item: WorkflowOrderItem): boolean =>
  item.status === ORDER_ITEM_STATUS.CANCELLED ||
  (item.status === ORDER_ITEM_STATUS.COMPLETED && item.resultStatus !== ORDER_ITEM_RESULT_STATUS.PENDING);

export const hasUnfinishedItems = (items: WorkflowOrderItem[] = []): boolean =>
  items.some((item) => !isItemFinished(item));

/** Tổng tiền các dịch vụ còn hiệu lực (bỏ dịch vụ đã hủy). */
export const sumActiveItems = (items: Array<WorkflowOrderItem & { price: number | string; quantity: number }> = []): number =>
  items.filter(isActiveItem).reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);

/** Số tiền còn phải thu. */
export const sumOutstanding = (items: Array<WorkflowOrderItem & { price: number | string; quantity: number }> = []): number =>
  items
    .filter((item) => isActiveItem(item) && !item.isPaid)
    .reduce((sum, item) => sum + Number(item.price) * item.quantity, 0);

/** Trạng thái mặc định khi điều phối mà không chỉ định trạng thái đích. */
/**
 * Lượt khám đã khám xong (CLINICAL_EXAM_DONE) được kết thúc khi mọi dịch vụ đã có kết quả và đã thu tiền
 * (vd khám không chỉ định CLS, bác sĩ bấm hoàn thành trước khi thu tiền khám).
 */
export const canCloseAfterExam = (status: string, items: WorkflowOrderItem[] = []): boolean =>
  status === PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE && !hasUnfinishedItems(items) && !hasUnpaidActiveItems(items);

export function resolveDefaultTransferStatus(currentStatus: string): string | null {
  switch (currentStatus) {
    case PATIENT_VISIT_STATUS.ADMITTED:
    case PATIENT_VISIT_STATUS.WAITING:
    case LEGACY_VISIT_STATUSES.IN_ROOM:
    case PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM:
    case PATIENT_VISIT_STATUS.IN_CLINICAL_EXAM:
      return PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM;
    case PATIENT_VISIT_STATUS.PENDING_PAYMENT:
    case PATIENT_VISIT_STATUS.CLINICAL_EXAM_DONE:
    case PATIENT_VISIT_STATUS.WAITING_SERVICE:
    case PATIENT_VISIT_STATUS.IN_SERVICE:
      return PATIENT_VISIT_STATUS.WAITING_SERVICE;
    case PATIENT_VISIT_STATUS.ALL_SERVICES_DONE:
    case PATIENT_VISIT_STATUS.WAITING_RESULTS:
    case PATIENT_VISIT_STATUS.WAITING_CONCLUSION:
      return PATIENT_VISIT_STATUS.WAITING_CONCLUSION;
    default:
      return null;
  }
}

/**
 * Kiểm tra một lần điều phối. Trả về thông báo lỗi (tiếng Việt) hoặc null nếu hợp lệ.
 * - Không điều phối lượt đã kết thúc hoặc đang kết luận.
 * - Chỉ được chuyển sang các trạng thái "chờ" (khám / thực hiện / kết luận).
 * - Sang phòng thực hiện dịch vụ: không còn dịch vụ chưa thu tiền.
 * - Sang kết luận: mọi dịch vụ đã xong và có kết quả.
 */
export function validateTransfer(
  currentStatus: string,
  targetStatus: string,
  items: WorkflowOrderItem[] = [],
): string | null {
  if (VISIT_TERMINAL_STATUSES.includes(currentStatus)) {
    return `Lượt khám đã ở trạng thái ${currentStatus}, không thể điều phối.`;
  }
  if (currentStatus === PATIENT_VISIT_STATUS.IN_CONCLUSION) {
    return 'Bệnh nhân đang được kết luận, hãy kết thúc lượt khám thay vì điều phối.';
  }
  if (!VISIT_TRANSFER_TARGET_STATUSES.includes(targetStatus)) {
    return `Không thể điều phối sang trạng thái ${targetStatus}. Trạng thái hợp lệ: ${VISIT_TRANSFER_TARGET_STATUSES.join(', ')}.`;
  }
  if (targetStatus === PATIENT_VISIT_STATUS.WAITING_SERVICE) {
    if (!items.some(isActiveItem)) {
      return 'Lượt khám chưa có dịch vụ nào để thực hiện.';
    }
    if (hasUnpaidActiveItems(items)) {
      return 'Bệnh nhân còn dịch vụ chưa thanh toán, vui lòng thu tiền trước khi chuyển phòng thực hiện.';
    }
  }
  // Dịch vụ khám lâm sàng còn mở là bình thường (bác sĩ quên bấm "Hoàn thành khám" trước khi gửi đi CLS);
  // bác sĩ sẽ đóng nó khi kết luận. Chỉ chặn khi còn dịch vụ CLS chưa xong/chưa có kết quả.
  if (
    targetStatus === PATIENT_VISIT_STATUS.WAITING_CONCLUSION &&
    items.some((item) => !isItemFinished(item) && !isClinicalExamItem(item))
  ) {
    return 'Còn dịch vụ chưa thực hiện xong hoặc chưa có kết quả, chưa thể chuyển kết luận.';
  }
  return null;
}
