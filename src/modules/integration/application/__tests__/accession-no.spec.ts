import { pickAccessionNo } from '../../domain/accession-no';

describe('pickAccessionNo (mã phiếu gửi D-RADS)', () => {
  it('dùng số thứ tự đề xuất khi chưa cấp', () => {
    expect(pickAccessionNo('ORD1', 2, [])).toBe('ORD1-2');
  });
  it('dòng bị xoá rồi thêm lại: không cấp lại số đã dùng', () => {
    expect(pickAccessionNo('ORD1', 2, ['ORD1-2', 'ORD1-3'])).toBe('ORD1-4');
  });
  it('chỉ so trùng trong cùng mã đơn', () => {
    expect(pickAccessionNo('ORD1', 1, ['ORD2-1', 'ORD1-10'])).toBe('ORD1-1');
  });
  it('số đề xuất không hợp lệ -> bắt đầu từ 1', () => {
    expect(pickAccessionNo('ORD1', NaN, ['ORD1-1'])).toBe('ORD1-2');
    expect(pickAccessionNo('ORD1', 0, [])).toBe('ORD1-1');
  });
});
