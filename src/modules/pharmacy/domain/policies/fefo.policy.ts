import { BadRequestException } from '@nestjs/common';

export interface BatchStockCandidate {
  id: string;
  batchNumber: string;
  expiryDate: string;
  quantityOnHand: number;
  sellingPrice: number;
}

export interface FefoAllocation {
  batchId: string;
  batchNumber: string;
  expiryDate: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

/**
 * Thuật toán xuất kho FEFO (First-Expired-First-Out):
 * Chỉ lấy các lô còn tồn > 0 và chưa hết hạn (>= todayIso), ưu tiên lô hết hạn sớm nhất.
 */
export function allocateFefoBatches(
  batches: BatchStockCandidate[],
  requestedQty: number,
  todayIso: string,
  medicationLabel = 'Thuốc',
): FefoAllocation[] {
  if (!Number.isFinite(requestedQty) || requestedQty <= 0) {
    throw new BadRequestException(`Số lượng xuất của "${medicationLabel}" phải lớn hơn 0`);
  }

  const eligible = batches
    .filter((b) => b.quantityOnHand > 0 && b.expiryDate >= todayIso)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));

  const totalAvailable = eligible.reduce((sum, b) => sum + b.quantityOnHand, 0);
  if (totalAvailable < requestedQty) {
    throw new BadRequestException(
      `"${medicationLabel}" không đủ tồn kho khả dụng (cần ${requestedQty}, còn ${totalAvailable})`,
    );
  }

  const plan: FefoAllocation[] = [];
  let remaining = requestedQty;
  for (const b of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(b.quantityOnHand, remaining);
    plan.push({
      batchId: b.id,
      batchNumber: b.batchNumber,
      expiryDate: b.expiryDate,
      quantity: take,
      unitPrice: b.sellingPrice,
      lineTotal: take * b.sellingPrice,
    });
    remaining -= take;
  }
  return plan;
}
