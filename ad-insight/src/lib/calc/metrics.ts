/**
 * 기획서 §13 필수 계산식. 모든 함수는 순수 함수(입력 → 출력)이며 Decimal 을 쓴다.
 * 화면 · AI · 보고서 · 대행사 검증이 모두 이 파일의 결과만 사용한다 (AI 가 직접 계산하지 않음).
 */
import { type Calc, D, Decimal, type Num, div, fail, ok, pct } from "./decimal";

/** 순매출 = 총판매금액 - 취소 및 환불 반영 금액 (환불이 더 크면 음수 그대로 — 숨기지 않는다) */
export function netSales(grossSales: Num, refunds: Num): Decimal {
  return D(grossSales).minus(D(refunds));
}

/** 광고비 차감 전 공헌이익 = 순매출 - 상품원가 - 판매 관련 변동비 */
export function contributionBeforeAds(net: Num, productCost: Num, variableCost: Num): Decimal {
  return D(net).minus(D(productCost)).minus(D(variableCost));
}

/**
 * 광고비 차감 후 공헌이익 = 광고비 차감 전 공헌이익 - 광고비 - 관련 대행 수수료
 * agencyFeeRate: 광고비에 비례하는 대행 수수료율(소수, 예 0.15). 정액 수수료는 agencyFeeFixed.
 */
export function contributionAfterAds(
  before: Num,
  adSpend: Num,
  opts: { agencyFeeRate?: Num; agencyFeeFixed?: Num } = {},
): Decimal {
  const fee = D(adSpend).times(D(opts.agencyFeeRate ?? 0)).plus(D(opts.agencyFeeFixed ?? 0));
  return D(before).minus(D(adSpend)).minus(fee);
}

/** 광고비 차감 전 공헌이익률(%) = 공헌이익 / 순매출 × 100. 순매출 ≤ 0 이면 계산 불가 */
export function contributionMarginPct(contribution: Num, net: Num): Calc {
  if (D(net).lte(0)) return fail("divide_by_zero");
  return pct(contribution, net);
}

/** ROAS(%) = 광고 전환매출 / 광고비 × 100 */
export const roas = (adRevenue: Num, adSpend: Num): Calc => pct(adRevenue, adSpend);

/** MER(배) = 전체 매출 / 전체 광고비 */
export const mer = (totalSales: Num, totalAdSpend: Num): Calc => div(totalSales, totalAdSpend);

/** 광고비율(%) = 전체 광고비 / 전체 순매출 × 100. 순매출 ≤ 0 이면 계산 불가 */
export function adCostRatio(totalAdSpend: Num, net: Num): Calc {
  if (D(net).lte(0)) return fail("divide_by_zero");
  return pct(totalAdSpend, net);
}

/** CPA = 광고비 / 구매전환수 */
export const cpa = (adSpend: Num, conversions: Num): Calc => div(adSpend, conversions);
/** CPC = 광고비 / 클릭수 */
export const cpc = (adSpend: Num, clicks: Num): Calc => div(adSpend, clicks);
/** CTR(%) = 클릭수 / 노출수 × 100 */
export const ctr = (clicks: Num, impressions: Num): Calc => pct(clicks, impressions);
/** CVR(%) = 구매전환수 / 클릭수 × 100 */
export const cvr = (conversions: Num, clicks: Num): Calc => pct(conversions, clicks);
/** CPM = 광고비 / 노출수 × 1000 */
export function cpm(adSpend: Num, impressions: Num): Calc {
  const r = div(adSpend, impressions);
  return r.ok ? ok(r.value.times(1000)) : r;
}

/**
 * 광고비에 비례하는 비용(대행 수수료 등)이 있으면 광고비 1원이 실제로는 (1 + 비율)원이 든다.
 * 그만큼 손익분기 ROAS 가 올라간다.
 */
function adCostMultiplier(adLinkedFeeRate: Num | undefined): Decimal {
  return D(1).plus(D(adLinkedFeeRate ?? 0));
}

/**
 * 손익분기 ROAS(%) = 100 / 광고비 차감 전 공헌이익률(소수) × (1 + 광고비 비례 수수료율)
 * 공헌이익률 ≤ 0 이면 아무리 광고를 잘해도 이익이 안 남는다 → 손익분기 불가능.
 */
export function breakEvenRoas(marginRate: Num, adLinkedFeeRate?: Num): Calc {
  const m = D(marginRate);
  if (m.lte(0)) return fail("no_break_even");
  return ok(D(100).div(m).times(adCostMultiplier(adLinkedFeeRate)));
}

/** 목표 이익률 반영 필요 ROAS(%) = 100 / (공헌이익률 - 목표이익률) × (1 + 수수료율) */
export function targetRoasForMargin(marginRate: Num, targetProfitRate: Num, adLinkedFeeRate?: Num): Calc {
  const room = D(marginRate).minus(D(targetProfitRate));
  if (room.lte(0)) return fail("no_break_even");
  return ok(D(100).div(room).times(adCostMultiplier(adLinkedFeeRate)));
}

/**
 * 허용 최대 CPA = (광고 구매 1건당 공헌이익 - 목표 주문당 이익) / (1 + 수수료율)
 * 0 이하이면 광고로 주문을 받아서는 목표 이익을 낼 수 없음.
 */
export function maxCpa(contributionPerOrder: Num, targetProfitPerOrder: Num = 0, adLinkedFeeRate?: Num): Calc {
  const room = D(contributionPerOrder).minus(D(targetProfitPerOrder));
  if (room.lte(0)) return fail("no_break_even");
  return ok(room.div(adCostMultiplier(adLinkedFeeRate)));
}

/**
 * 허용 최대 CPC = 허용 최대 CPA × 예상 구매전환율(소수)
 * 평균 클릭비용 기준의 손익선이며 실제 입찰가와 같지 않다.
 */
export function maxCpc(maxCpaValue: Calc, expectedCvrRate: Num): Calc {
  if (!maxCpaValue.ok) return maxCpaValue;
  const c = D(expectedCvrRate);
  if (c.lte(0)) return fail("divide_by_zero");
  return ok(maxCpaValue.value.times(c));
}

/** 일평균 = 합계 / 일수 */
export function dailyAverage(total: Num, days: number): Calc {
  return div(total, days);
}
