/**
 * 상품 1개(옵션 1개) 판매당 공헌이익 — 원가 이력 한 줄로 계산.
 * 이미 정산금액에 반영된 수수료(feesAlreadyInSettlement)는 다시 빼지 않는다.
 */
import { type Calc, D, Decimal, type Num, fail } from "./decimal";
import { breakEvenRoas, maxCpa, maxCpc, targetRoasForMargin } from "./metrics";

export interface UnitCostInput {
  salePrice: Num | null;
  purchaseCost?: Num | null;
  shippingCost?: Num | null;
  customerShippingFee?: Num | null;
  boxCost?: Num | null;
  packagingCost?: Num | null;
  icePackCost?: Num | null;
  cushionCost?: Num | null;
  laborCost?: Num | null;
  platformFeeRate?: Num | null;
  paymentFeeRate?: Num | null;
  sellerCoupon?: Num | null;
  otherVariableCost?: Num | null;
  wasteRate?: Num | null;
  otherCost?: Num | null;
  feesAlreadyInSettlement?: boolean;
}

export interface UnitEconomics {
  /** 실제 받는 금액 = 판매가 - 판매자 쿠폰 + 고객 부담 배송비 */
  revenue: Decimal;
  costs: { label: string; amount: Decimal }[];
  totalCost: Decimal;
  /** 광고비 차감 전 1개당 공헌이익 */
  contribution: Decimal;
  marginRate: Calc;
  breakEvenRoas: Calc;
  missing: string[];
}

export function unitEconomics(c: UnitCostInput): UnitEconomics | null {
  if (c.salePrice === null || c.salePrice === undefined || D(c.salePrice).lte(0)) return null;
  const price = D(c.salePrice);
  const revenue = price.minus(D(c.sellerCoupon)).plus(D(c.customerShippingFee));
  const missing: string[] = [];
  if (c.purchaseCost === null || c.purchaseCost === undefined) missing.push("매입원가");
  if (c.shippingCost === null || c.shippingCost === undefined) missing.push("배송비");
  const feeBase = price.minus(D(c.sellerCoupon));
  const fees = c.feesAlreadyInSettlement ? D(0) : feeBase.times(D(c.platformFeeRate).plus(D(c.paymentFeeRate)));
  const costs = [
    { label: "매입원가", amount: D(c.purchaseCost) },
    { label: "폐기 손실(예상)", amount: D(c.purchaseCost).times(D(c.wasteRate)) },
    { label: "배송비", amount: D(c.shippingCost) },
    { label: "박스 · 포장재 · 아이스팩 · 완충재", amount: D(c.boxCost).plus(D(c.packagingCost)).plus(D(c.icePackCost)).plus(D(c.cushionCost)) },
    { label: "작업 인건비", amount: D(c.laborCost) },
    { label: c.feesAlreadyInSettlement ? "수수료 (정산 반영됨 · 미차감)" : "네이버 · 결제 수수료", amount: fees },
    { label: "기타 비용", amount: D(c.otherVariableCost).plus(D(c.otherCost)) },
  ];
  const totalCost = costs.reduce((a, x) => a.plus(x.amount), D(0));
  const contribution = revenue.minus(totalCost);
  const marginRate: Calc = revenue.lte(0) ? fail("divide_by_zero") : { ok: true, value: contribution.div(revenue) };
  return { revenue, costs, totalCost, contribution, marginRate, breakEvenRoas: marginRate.ok ? breakEvenRoas(marginRate.value) : marginRate, missing };
}

/** 광고 기준선: 손익분기 · 목표 ROAS, 허용 최대 CPA · CPC */
export function adThresholds(u: UnitEconomics, opts: { targetMarginRate?: Num; agencyFeeRate?: Num; expectedCvrRate?: Num } = {}) {
  const fee = opts.agencyFeeRate ?? 0;
  const be = u.marginRate.ok ? breakEvenRoas(u.marginRate.value, fee) : u.marginRate;
  const target = u.marginRate.ok ? targetRoasForMargin(u.marginRate.value, opts.targetMarginRate ?? 0, fee) : u.marginRate;
  const targetProfit = u.revenue.times(D(opts.targetMarginRate ?? 0));
  const cpaMax = maxCpa(u.contribution, targetProfit, fee);
  const cpcMax = opts.expectedCvrRate !== undefined ? maxCpc(cpaMax, opts.expectedCvrRate) : fail("missing");
  return { breakEvenRoas: be, targetRoas: target, maxCpa: cpaMax, maxCpc: cpcMax };
}
