import {
  hasUnfinishedItems,
  hasUnpaidActiveItems,
  resolveDefaultTransferStatus,
  sumActiveItems,
  sumOutstanding,
  validateTransfer,
} from '../visit-status.policy';
import {
  LEGACY_VISIT_STATUSES,
  ORDER_ITEM_RESULT_STATUS,
  ORDER_ITEM_STATUS,
  PATIENT_VISIT_STATUS,
} from '../../constants/workflow.constants';

const item = (overrides: Record<string, unknown> = {}) => ({
  status: ORDER_ITEM_STATUS.PENDING,
  isPaid: false,
  resultStatus: ORDER_ITEM_RESULT_STATUS.NONE,
  price: 100000,
  quantity: 1,
  ...overrides,
});

describe('visit-status.policy', () => {
  describe('money helpers', () => {
    it('excludes cancelled items from totals and outstanding', () => {
      const items = [
        item({ isPaid: true }),
        item({ price: 50000, quantity: 2 }),
        item({ status: ORDER_ITEM_STATUS.CANCELLED, price: 999999 }),
      ];
      expect(sumActiveItems(items)).toBe(200000);
      expect(sumOutstanding(items)).toBe(100000);
    });

    it('accepts decimal prices returned as strings by Postgres', () => {
      expect(sumOutstanding([item({ price: '120000.00' })])).toBe(120000);
    });

    it('detects unpaid active items but ignores unpaid cancelled ones', () => {
      expect(hasUnpaidActiveItems([item({ status: ORDER_ITEM_STATUS.CANCELLED })])).toBe(false);
      expect(hasUnpaidActiveItems([item()])).toBe(true);
    });

    it('treats completed items that still wait for results as unfinished', () => {
      expect(
        hasUnfinishedItems([item({ status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.PENDING })]),
      ).toBe(true);
      expect(
        hasUnfinishedItems([item({ status: ORDER_ITEM_STATUS.COMPLETED, resultStatus: ORDER_ITEM_RESULT_STATUS.COMPLETED })]),
      ).toBe(false);
    });
  });

  describe('resolveDefaultTransferStatus', () => {
    it.each([
      [PATIENT_VISIT_STATUS.ADMITTED, PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM],
      [LEGACY_VISIT_STATUSES.IN_ROOM, PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM],
      [PATIENT_VISIT_STATUS.PENDING_PAYMENT, PATIENT_VISIT_STATUS.WAITING_SERVICE],
      [PATIENT_VISIT_STATUS.WAITING_RESULTS, PATIENT_VISIT_STATUS.WAITING_CONCLUSION],
      [PATIENT_VISIT_STATUS.COMPLETED, null],
      [PATIENT_VISIT_STATUS.IN_CONCLUSION, null],
    ])('%s -> %s', (current, expected) => {
      expect(resolveDefaultTransferStatus(current)).toBe(expected);
    });
  });

  describe('validateTransfer', () => {
    it('rejects transfers of completed or cancelled visits', () => {
      expect(validateTransfer(PATIENT_VISIT_STATUS.COMPLETED, PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM, [])).not.toBeNull();
      expect(validateTransfer(PATIENT_VISIT_STATUS.CANCELLED, PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM, [])).not.toBeNull();
    });

    it('rejects a target status that is not a dispatch target', () => {
      expect(validateTransfer(PATIENT_VISIT_STATUS.ADMITTED, PATIENT_VISIT_STATUS.COMPLETED, [])).not.toBeNull();
    });

    it('requires paid services before WAITING_SERVICE', () => {
      expect(validateTransfer(PATIENT_VISIT_STATUS.PENDING_PAYMENT, PATIENT_VISIT_STATUS.WAITING_SERVICE, [])).not.toBeNull();
      expect(validateTransfer(PATIENT_VISIT_STATUS.PENDING_PAYMENT, PATIENT_VISIT_STATUS.WAITING_SERVICE, [item()])).not.toBeNull();
      expect(
        validateTransfer(PATIENT_VISIT_STATUS.PENDING_PAYMENT, PATIENT_VISIT_STATUS.WAITING_SERVICE, [item({ isPaid: true })]),
      ).toBeNull();
    });

    it('requires all services finished before WAITING_CONCLUSION', () => {
      expect(
        validateTransfer(PATIENT_VISIT_STATUS.IN_SERVICE, PATIENT_VISIT_STATUS.WAITING_CONCLUSION, [item({ isPaid: true })]),
      ).not.toBeNull();
      expect(
        validateTransfer(PATIENT_VISIT_STATUS.ALL_SERVICES_DONE, PATIENT_VISIT_STATUS.WAITING_CONCLUSION, [
          item({ isPaid: true, status: ORDER_ITEM_STATUS.COMPLETED }),
        ]),
      ).toBeNull();
    });

    it('lets a patient return for conclusion while only the clinical exam fee item is still open', () => {
      const exam = item({ isPaid: true, status: 'PENDING', service: { category: 'EXAMINATION' } });
      const lab = item({ isPaid: true, status: 'COMPLETED', resultStatus: 'COMPLETED', service: { category: 'LAB_TEST' } });
      expect(validateTransfer(PATIENT_VISIT_STATUS.IN_SERVICE, PATIENT_VISIT_STATUS.WAITING_CONCLUSION, [exam, lab])).toBeNull();
      const labPending = item({ isPaid: true, status: 'IN_PROGRESS', service: { category: 'LAB_TEST' } });
      expect(validateTransfer(PATIENT_VISIT_STATUS.IN_SERVICE, PATIENT_VISIT_STATUS.WAITING_CONCLUSION, [exam, labPending])).toMatch(
        /chưa thể chuyển kết luận/,
      );
    });

    it('allows the first clinical dispatch of an admitted patient', () => {
      expect(validateTransfer(PATIENT_VISIT_STATUS.ADMITTED, PATIENT_VISIT_STATUS.WAITING_CLINICAL_EXAM, [])).toBeNull();
    });
  });
});
