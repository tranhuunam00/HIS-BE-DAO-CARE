import { SERVICE_PRICE_TYPE } from '../../../../common/constants/workflow.constants';

export interface ServicePriceLike {
  priceType: string;
  amount: number | string;
  effectiveDate: Date | string;
}

/**
 * Giá áp dụng của dịch vụ tại một thời điểm: giá niêm yết (LISTED) có ngày hiệu lực gần nhất
 * không sau ngày đó; nếu chưa có thì lấy giá niêm yết sớm nhất; không có giá niêm yết thì lấy giá đầu tiên.
 */
export function resolveActivePrice(prices: ServicePriceLike[], targetDate: Date): number {
  if (!prices || prices.length === 0) {
    return 0;
  }

  const listedPrices = prices.filter(p => p.priceType === SERVICE_PRICE_TYPE.LISTED);
  if (listedPrices.length === 0) {
    return prices[0] ? Number(prices[0].amount) : 0;
  }

  const targetTime = new Date(targetDate).setHours(0, 0, 0, 0);

  const eligiblePrices = listedPrices.filter(p => {
    const effTime = new Date(p.effectiveDate).setHours(0, 0, 0, 0);
    return effTime <= targetTime;
  });

  if (eligiblePrices.length === 0) {
    const sortedByDateAsc = [...listedPrices].sort((a, b) => 
      new Date(a.effectiveDate).getTime() - new Date(b.effectiveDate).getTime()
    );
    return Number(sortedByDateAsc[0].amount);
  }

  const sortedByDateDesc = eligiblePrices.sort((a, b) => 
    new Date(b.effectiveDate).getTime() - new Date(a.effectiveDate).getTime()
  );

  return Number(sortedByDateDesc[0].amount);
}
