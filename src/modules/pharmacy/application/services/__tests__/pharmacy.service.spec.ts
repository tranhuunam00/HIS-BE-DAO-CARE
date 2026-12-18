import { BadRequestException } from '@nestjs/common';
import { allocateFefoBatches } from '../../../domain/policies/fefo.policy';

describe('Pharmacy FEFO Policy', () => {
  const today = '2026-12-18';

  it('ưu tiên xuất lô có hạn dùng gần nhất còn hiệu lực và tính đúng thành tiền', () => {
    const plan = allocateFefoBatches(
      [
        { id: 'b-expired', batchNumber: 'LOT-00', expiryDate: '2026-12-01', quantityOnHand: 50, sellingPrice: 1000 },
        { id: 'b-late', batchNumber: 'LOT-02', expiryDate: '2027-06-01', quantityOnHand: 30, sellingPrice: 1500 },
        { id: 'b-soon', batchNumber: 'LOT-01', expiryDate: '2027-01-15', quantityOnHand: 10, sellingPrice: 1200 },
      ],
      18,
      today,
      'Paracetamol 500mg',
    );

    expect(plan).toEqual([
      { batchId: 'b-soon', batchNumber: 'LOT-01', expiryDate: '2027-01-15', quantity: 10, unitPrice: 1200, lineTotal: 12000 },
      { batchId: 'b-late', batchNumber: 'LOT-02', expiryDate: '2027-06-01', quantity: 8, unitPrice: 1500, lineTotal: 12000 },
    ]);
  });

  it('báo lỗi khi tổng tồn khả dụng (không tính lô hết hạn) nhỏ hơn số lượng cần xuất', () => {
    expect(() =>
      allocateFefoBatches(
        [
          { id: 'b-expired', batchNumber: 'LOT-00', expiryDate: '2026-11-01', quantityOnHand: 100, sellingPrice: 1000 },
          { id: 'b-ok', batchNumber: 'LOT-01', expiryDate: '2027-05-01', quantityOnHand: 5, sellingPrice: 1000 },
        ],
        10,
        today,
        'Amoxicillin',
      ),
    ).toThrow(BadRequestException);
  });

  it('từ chối số lượng <= 0', () => {
    expect(() => allocateFefoBatches([], 0, today, 'Test')).toThrow(BadRequestException);
  });
});
