import { buildDradsFacility } from '../../domain/facility';

describe('buildDradsFacility', () => {
  it('ghép địa chỉ đầy đủ và lấy hotline chi nhánh', () => {
    expect(
      buildDradsFacility({
        branch_name: 'E2E Cơ sở Cầu Giấy',
        branch_address_detail: ' 25 Nguyễn Khánh Toàn ',
        branch_district: 'Cầu Giấy',
        branch_province: 'Hà Nội',
        branch_hotline: '1900 1234',
      }),
    ).toEqual({
      name: 'E2E Cơ sở Cầu Giấy',
      address: '25 Nguyễn Khánh Toàn, Cầu Giấy, Hà Nội',
      phone: '1900 1234',
    });
  });

  it('bỏ phần địa chỉ trống', () => {
    expect(
      buildDradsFacility({
        branch_name: 'CS1',
        branch_address_detail: null,
        branch_district: '',
        branch_province: 'Hà Nội',
        branch_hotline: null,
      }),
    ).toEqual({ name: 'CS1', address: 'Hà Nội', phone: null });
  });

  it('lượt không có chi nhánh thì không gửi cơ sở', () => {
    expect(
      buildDradsFacility({
        branch_name: null,
        branch_address_detail: null,
        branch_district: null,
        branch_province: null,
        branch_hotline: null,
      }),
    ).toBeNull();
  });
});
