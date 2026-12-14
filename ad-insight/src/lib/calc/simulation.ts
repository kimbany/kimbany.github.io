/**
 * 광고비 · 매출 시뮬레이션 (기획서 §17). 모든 가정은 화면에 그대로 공개한다.
 * 광고비를 늘리면 같은 효율이 유지되지 않을 수 있어 보수적 · 기본 · 낙관적 3가지로 계산한다.
 */
import { type Calc, D, Decimal, div, fail, ok, pct } from "./decimal";

export interface SimInput {
  dailyAdSpend: number;
  avgCpc: number;
  /** 광고 클릭 후 실제 방문 비율 (%) */
  clickToVisitPct: number;
  organicVisits: number;
  /** 구매전환율 (%) — 방문 → 주문 */
  cvrPct: number;
  aov: number;
  costRatePct: number;
  feePct: number;
  shippingPerOrder: number;
  discountPct: number;
  targetMarginPct: number;
}

export interface SimOutput {
  clicks: Decimal;
  visits: Decimal;
  orders: Decimal;
  dailySales: Decimal;
  monthlySales: Decimal;
  adSpend: Decimal;
  contribution: Decimal;
  roas: Calc;
  mer: Calc;
  adCostRatio: Calc;
  /** 광고비 없이 공헌이익이 0 이 되는 광고비 = 광고비 차감 전 이익 */
  breakEvenAdSpend: Decimal;
}

export function simulate(i: SimInput): SimOutput {
  const clicks = i.avgCpc > 0 ? D(i.dailyAdSpend).div(i.avgCpc) : D(0);
  const adVisits = clicks.times(i.clickToVisitPct).div(100);
  const visits = adVisits.plus(i.organicVisits);
  const orders = visits.times(i.cvrPct).div(100);
  const price = D(i.aov).times(D(1).minus(D(i.discountPct).div(100)));
  const sales = orders.times(price);
  const variable = sales.times(D(i.costRatePct).plus(i.feePct).div(100)).plus(orders.times(i.shippingPerOrder));
  const before = sales.minus(variable);
  const adSales = adVisits.times(i.cvrPct).div(100).times(price);
  return {
    clicks,
    visits,
    orders,
    dailySales: sales,
    monthlySales: sales.times(30),
    adSpend: D(i.dailyAdSpend),
    contribution: before.minus(i.dailyAdSpend),
    roas: pct(adSales, i.dailyAdSpend),
    mer: div(sales, i.dailyAdSpend),
    adCostRatio: sales.lte(0) ? fail("divide_by_zero") : pct(i.dailyAdSpend, sales),
    breakEvenAdSpend: before,
  };
}

export type Scenario = { key: string; label: string; apply: (i: SimInput) => SimInput };

export const SCENARIOS: Scenario[] = [
  { key: "now", label: "현재", apply: (i) => i },
  { key: "ad+10", label: "광고비 10% 증액", apply: (i) => ({ ...i, dailyAdSpend: i.dailyAdSpend * 1.1 }) },
  { key: "ad+20", label: "광고비 20% 증액", apply: (i) => ({ ...i, dailyAdSpend: i.dailyAdSpend * 1.2 }) },
  { key: "ad-30", label: "광고비 30% 감액", apply: (i) => ({ ...i, dailyAdSpend: i.dailyAdSpend * 0.7 }) },
  { key: "cpc-10", label: "CPC 10% 절감", apply: (i) => ({ ...i, avgCpc: i.avgCpc * 0.9 }) },
  { key: "cvr+1", label: "구매전환율 +1%p", apply: (i) => ({ ...i, cvrPct: i.cvrPct + 1 }) },
  { key: "aov+3000", label: "객단가 +3,000원", apply: (i) => ({ ...i, aov: i.aov + 3000 }) },
  { key: "disc+5", label: "할인율 +5%p", apply: (i) => ({ ...i, discountPct: i.discountPct + 5 }) },
  { key: "org+30", label: "자연 유입 +30%", apply: (i) => ({ ...i, organicVisits: i.organicVisits * 1.3 }) },
];

/**
 * 광고비가 늘어날 때 효율 가정:
 *  - 낙관적: CPC 그대로
 *  - 기본: 늘어난 광고비 비율의 절반만큼 CPC 상승 (예: +20% → CPC +10%)
 *  - 보수적: 늘어난 광고비 비율만큼 CPC 상승 (예: +20% → CPC +20%) — 추가 클릭이 거의 안 늘어남
 */
export function withEfficiency(base: SimInput, scenario: SimInput, mode: "conservative" | "base" | "optimistic"): SimInput {
  const inc = base.dailyAdSpend > 0 ? scenario.dailyAdSpend / base.dailyAdSpend - 1 : 0;
  if (inc <= 0 || mode === "optimistic") return scenario;
  const k = mode === "base" ? 0.5 : 1;
  return { ...scenario, avgCpc: scenario.avgCpc * (1 + inc * k) };
}

export const EFFICIENCY_NOTE =
  "광고비를 늘리면 비싼 키워드 · 덜 관심 있는 손님까지 광고가 나가서 클릭당 비용이 오르는 게 보통이에요. 낙관적=CPC 그대로, 기본=늘린 비율의 절반만큼 CPC 상승, 보수적=늘린 비율만큼 CPC 상승으로 가정했어요.";

/** 목표 일매출 역산 */
export function reverseTarget(i: SimInput, targetDailySales: number) {
  const price = D(i.aov).times(D(1).minus(D(i.discountPct).div(100)));
  if (price.lte(0) || i.cvrPct <= 0) return null;
  const orders = D(targetDailySales).div(price);
  const visits = orders.div(D(i.cvrPct).div(100));
  const extraVisits = Decimal.max(visits.minus(i.organicVisits), 0);
  const clicks = i.clickToVisitPct > 0 ? extraVisits.div(D(i.clickToVisitPct).div(100)) : D(0);
  const needAd = clicks.times(i.avgCpc);
  const sales = D(targetDailySales);
  const before = sales.minus(sales.times(D(i.costRatePct).plus(i.feePct).div(100))).minus(orders.times(i.shippingPerOrder));
  const maxAd = before.minus(sales.times(i.targetMarginPct).div(100));
  return {
    orders,
    visits,
    extraVisits,
    needAdSpend: needAd,
    maxAllowedAdSpend: maxAd,
    feasible: needAd.lte(maxAd),
    targetCvr: ok(D(i.cvrPct)),
  };
}
