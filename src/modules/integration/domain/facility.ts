export interface BranchContactRow {
  branch_name: string | null;
  branch_address_detail: string | null;
  branch_district: string | null;
  branch_province: string | null;
  branch_hotline: string | null;
}

export interface DradsFacility {
  name: string | null;
  address: string | null;
  phone: string | null;
}

const clean = (v: string | null | undefined) => (v ?? '').trim();

/**
 * Cơ sở D-CARE nơi chỉ định, gửi kèm ca sang D-RADS để in header phiếu (địa chỉ, SĐT thật).
 * Địa chỉ ghép "số nhà/đường, quận, tỉnh"; bỏ phần trống. Không có chi nhánh -> null.
 */
export function buildDradsFacility(
  row: BranchContactRow,
): DradsFacility | null {
  const name = clean(row.branch_name);
  const address = [
    row.branch_address_detail,
    row.branch_district,
    row.branch_province,
  ]
    .map(clean)
    .filter(Boolean)
    .join(', ');
  const phone = clean(row.branch_hotline);
  if (!name && !address && !phone) return null;
  return { name: name || null, address: address || null, phone: phone || null };
}
