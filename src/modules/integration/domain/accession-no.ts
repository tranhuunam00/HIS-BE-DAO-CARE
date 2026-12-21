/**
 * Mã phiếu (accession_no) gửi D-RADS cho 1 dòng chỉ định: `<mã đơn>-<số thứ tự>`.
 * Số thứ tự đếm theo các dòng còn trong đơn có thể lặp lại khi dòng bị xoá rồi thêm lại,
 * mà D-RADS chặn trùng mã phiếu -> bỏ qua mọi số đã cấp (kể cả của dòng đã xoá/huỷ).
 */
export function pickAccessionNo(
  orderCode: string,
  preferredSeq: number,
  usedAccessionNos: readonly string[],
): string {
  const used = new Set(usedAccessionNos);
  let seq = Number.isFinite(preferredSeq) && preferredSeq > 0 ? Math.floor(preferredSeq) : 1;
  while (used.has(`${orderCode}-${seq}`)) seq += 1;
  return `${orderCode}-${seq}`;
}
