/**
 * 이벤트(행사) 전후 비교 · 광고 통합 지표.
 * 입력은 "기간 집계"(일평균 또는 합계)이며, 합계를 일별로 쪼개 실제 관측값처럼 만들지 않는다.
 */
import { type Calc, D, Decimal, type Num, changeRate, div, fail, ok, pointDiff, sum } from "./decimal";
import { adCostRatio, mer, roas } from "./metrics";

export interface ChannelAdStats {
  spend: Num;
  /** 구매완료 전환매출 (플랫폼 기준 · 플랫폼마다 집계 방식이 다름) */
  conversionRevenue: Num;
  cpc?: Num;
  ctr?: Num;
  cvr?: Num;
  roas?: Num;
}

/** 한 기간의 일평균 집계 */
export interface PeriodDailyAverage {
  label: string;
  start: string;
  end: string;
  days: number;
  grossSales: Num;
  netSales: Num;
  /** 상품결제건수 (상품주문번호 기준) */
  paymentCount: Num;
  visits: Num;
  /** 구매전환율(%) — 스마트스토어 통계 기준 */
  conversionRate?: Num;
  sellerDiscount?: Num;
  sa?: ChannelAdStats;
  gfa?: ChannelAdStats;
}

export interface AdOverview {
  totalSpend: Decimal;
  /** SA + GFA 전환매출 단순 합계 — 실제 광고 매출이 아님 (중복 · 집계 기준 차이 가능) */
  conversionRevenueSimpleSum: Decimal;
  /** 순매출 대비 광고비(%) */
  adCostRatio: Calc;
  /** 순매출 기준 MER(배) */
  merNet: Calc;
  /** 총매출 기준 MER(배) */
  merGross: Calc;
  /** 순매출 - 광고비 (원가 반영 전 잔액 — 이익 아님) */
  netAfterAdSpend: Decimal;
  /** 광고 전환매출 단순합계 - 실제 총매출 (양수면 광고 매출이 실제 매출보다 큼) */
  conversionRevenueOverGross: Decimal;
  conversionRevenueExceedsSales: boolean;
  saRoas: Calc;
  gfaRoas: Calc;
}

export function adOverview(p: PeriodDailyAverage): AdOverview {
  const saSpend = D(p.sa?.spend);
  const gfaSpend = D(p.gfa?.spend);
  const totalSpend = saSpend.plus(gfaSpend);
  const simpleSum = D(p.sa?.conversionRevenue).plus(D(p.gfa?.conversionRevenue));
  const over = simpleSum.minus(D(p.grossSales));
  return {
    totalSpend,
    conversionRevenueSimpleSum: simpleSum,
    adCostRatio: adCostRatio(totalSpend, p.netSales),
    merNet: mer(p.netSales, totalSpend),
    merGross: mer(p.grossSales, totalSpend),
    netAfterAdSpend: D(p.netSales).minus(totalSpend),
    conversionRevenueOverGross: over,
    conversionRevenueExceedsSales: over.gt(0),
    saRoas: roas(D(p.sa?.conversionRevenue), saSpend),
    gfaRoas: roas(D(p.gfa?.conversionRevenue), gfaSpend),
  };
}

export interface EventComparison {
  pre: PeriodDailyAverage;
  post: PeriodDailyAverage;
  preAds: AdOverview;
  postAds: AdOverview;
  grossSalesChange: Calc;
  netSalesChange: Calc;
  paymentCountChange: Calc;
  visitsChange: Calc;
  /** 구매전환율 변화 (%p) */
  conversionRatePointChange: Calc;
  /** 상품결제 1건당 매출 */
  revenuePerPaymentPre: Calc;
  revenuePerPaymentPost: Calc;
  revenuePerPaymentChange: Calc;
  adSpendChange: Calc;
  /** 일평균 판매자 부담 할인 증가액 */
  sellerDiscountIncrease: Decimal;
  /** 일평균 총매출 증가액 */
  grossSalesIncrease: Decimal;
  /** 일평균 광고비 증가액 */
  adSpendIncrease: Decimal;
  /** 할인 증가 + 광고비 증가 (일평균) — 매출 증가를 위해 추가로 쓴 돈 */
  extraCostIncrease: Decimal;
  /** 기간 합계 (일평균 × 일수) — 합계는 일평균에서 역산한 값 */
  totals: { preGross: Decimal; postGross: Decimal; preNet: Decimal; postNet: Decimal };
}

const asCalc = (v: Num | undefined): Calc => (v === undefined ? fail("missing") : ok(D(v)));

export function compareEvent(pre: PeriodDailyAverage, post: PeriodDailyAverage): EventComparison {
  const preAds = adOverview(pre);
  const postAds = adOverview(post);
  const rppPre = div(pre.grossSales, pre.paymentCount);
  const rppPost = div(post.grossSales, post.paymentCount);
  const sellerDiscountIncrease = D(post.sellerDiscount).minus(D(pre.sellerDiscount));
  const adSpendIncrease = postAds.totalSpend.minus(preAds.totalSpend);
  return {
    pre,
    post,
    preAds,
    postAds,
    grossSalesChange: changeRate(post.grossSales, pre.grossSales),
    netSalesChange: changeRate(post.netSales, pre.netSales),
    paymentCountChange: changeRate(post.paymentCount, pre.paymentCount),
    visitsChange: changeRate(post.visits, pre.visits),
    conversionRatePointChange: pointDiff(asCalc(post.conversionRate), asCalc(pre.conversionRate)),
    revenuePerPaymentPre: rppPre,
    revenuePerPaymentPost: rppPost,
    revenuePerPaymentChange:
      rppPre.ok && rppPost.ok ? changeRate(rppPost.value, rppPre.value) : fail("divide_by_zero"),
    adSpendChange: changeRate(postAds.totalSpend, preAds.totalSpend),
    sellerDiscountIncrease,
    grossSalesIncrease: D(post.grossSales).minus(D(pre.grossSales)),
    adSpendIncrease,
    extraCostIncrease: sellerDiscountIncrease.plus(adSpendIncrease),
    totals: {
      preGross: D(pre.grossSales).times(pre.days),
      postGross: D(post.grossSales).times(post.days),
      preNet: D(pre.netSales).times(pre.days),
      postNet: D(post.netSales).times(post.days),
    },
  };
}

/** 기간 길이가 다른 두 합계를 일평균으로 비교 (예: 행사 전 3일 vs 행사 후 4일) */
export function dailyAverageGrowth(preTotal: Num, preDays: number, postTotal: Num, postDays: number): Calc {
  const a = div(preTotal, preDays);
  const b = div(postTotal, postDays);
  if (!a.ok) return a;
  if (!b.ok) return b;
  return changeRate(b.value, a.value);
}

export interface CampaignPerf {
  name: string;
  spend: Num;
  roas: Num;
  status?: "ON" | "OFF";
}

/** ROAS 가 기준(기본 100%) 미만인 캠페인과 그 광고비 합계 */
export function campaignsBelowRoas(campaigns: CampaignPerf[], thresholdPct: Num = 100) {
  const list = campaigns.filter((c) => D(c.roas).lt(D(thresholdPct)));
  return { campaigns: list, spendSum: sum(list.map((c) => c.spend)) };
}

/** 일별 매출 시계열 평균 (날짜 범위 포함) */
export function averageOf(series: { date: string; value: Num }[], start: string, end: string): Calc {
  const xs = series.filter((s) => s.date >= start && s.date <= end);
  if (xs.length === 0) return fail("missing");
  return div(sum(xs.map((s) => s.value)), xs.length);
}

/**
 * 행사 전에 이미 매출이 오르고 있었는지 확인.
 * baseline(행사 전 비교 기간보다 앞선 기간) 대비 행사 직전 기간의 일평균 증가율.
 */
export function preEventTrend(
  series: { date: string; value: Num }[],
  baseline: { start: string; end: string },
  pre: { start: string; end: string },
) {
  const b = averageOf(series, baseline.start, baseline.end);
  const p = averageOf(series, pre.start, pre.end);
  const growth = b.ok && p.ok ? changeRate(p.value, b.value) : fail("missing");
  return { baselineAvg: b, preAvg: p, growth };
}

/**
 * 곱셈 관계(매출 = 방문수 × 구매전환율 × 객단가)의 변화를 요인별로 나누는 Shapley 분해.
 * 각 요인 기여분의 합은 항상 실제 변화량과 정확히 같다.
 */
export function shapleyMultiplicative(before: Num[], after: Num[]): Decimal[] {
  const n = before.length;
  if (n !== after.length) throw new Error("factor length mismatch");
  const b = before.map(D);
  const a = after.map(D);
  const fact = (k: number): number => (k <= 1 ? 1 : k * fact(k - 1));
  const product = (mask: number) =>
    b.reduce((acc, _, i) => acc.times((mask >> i) & 1 ? a[i] : b[i]), new Decimal(1));
  const contributions: Decimal[] = [];
  for (let i = 0; i < n; i++) {
    let total = new Decimal(0);
    for (let mask = 0; mask < 1 << n; mask++) {
      if ((mask >> i) & 1) continue;
      const size = mask.toString(2).split("").filter((c) => c === "1").length;
      const weight = new Decimal(fact(size) * fact(n - size - 1)).div(fact(n));
      total = total.plus(weight.times(product(mask | (1 << i)).minus(product(mask))));
    }
    contributions.push(total);
  }
  return contributions;
}
