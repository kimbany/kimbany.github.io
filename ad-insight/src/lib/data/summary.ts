import "server-only";
import { prisma } from "@/lib/db/client";
import { D, type Calc, Decimal, div, fail, pct } from "@/lib/calc/decimal";
import { adCostRatio, mer, roas } from "@/lib/calc/metrics";
import { type DateRange, daysBetween, eachDay, tileRange } from "./period";
import { AD_PLATFORM_LABEL, type AdPlatformKey, brandAdTotal, expectedPlatforms } from "./ad-platforms";
import { activeSources } from "./mode";

export const STORE_KEYS = ["grossSales", "netSales", "paymentCount", "visits", "sellerDiscount", "orderCount", "refundAmount"] as const;
export const AD_KEYS = ["spend", "conversionRevenue", "clicks", "impressions", "conversions"] as const;
type StoreKey = (typeof STORE_KEYS)[number];

export type ValueSource = "daily" | "period" | null;
export interface MetricValue {
  value: Decimal | null;
  source: ValueSource;
}

export interface PeriodSummary {
  range: DateRange;
  days: number;
  store: Record<StoreKey, MetricValue>;
  sa: Record<(typeof AD_KEYS)[number], MetricValue>;
  gfa: Record<(typeof AD_KEYS)[number], MetricValue>;
  meta: Record<(typeof AD_KEYS)[number], MetricValue>;
  derived: {
    totalAdSpend: MetricValue;
    adRevenueSimpleSum: MetricValue;
    mer: Calc;
    adCostRatio: Calc;
    platformRoas: Calc;
    saRoas: Calc;
    gfaRoas: Calc;
    metaRoas: Calc;
    /** 브랜드가 한다고 설정한 광고 중 이 기간 숫자가 없는 것 (있으면 광고비 합계를 내지 않음) */
    adMissing: string[];
    conversionRate: Calc;
    revenuePerPayment: Calc;
    netAfterAdSpend: Decimal | null;
  };
  series: { date: string; grossSales: number | null; netSales: number | null; adSpend: number | null; visits: number | null }[];
  lastCollectedAt: Date | null;
  usedDemo: boolean;
  /** 데이터가 없어 합계에서 빠진 브랜드 */
  missingBrandIds: string[];
  /** 숫자마다, 일별 값이 빠진 날짜 (포함된 브랜드 중 하나라도 없으면 빠진 날) */
  storeMissingDays: Record<StoreKey, string[]>;
}

const empty = (): MetricValue => ({ value: null, source: null });
const iso = (d: Date) => d.toISOString().slice(0, 10);
const PRIORITY: Record<string, number> = { API: 3, UPLOAD: 2, MANUAL: 1, DEMO: 0 };

export { AD_PLATFORM_LABEL, type AdPlatformKey, brandAdTotal, expectedPlatforms } from "./ad-platforms";

function addMV(a: MetricValue, b: MetricValue): MetricValue {
  if (a.value === null || b.value === null) return empty();
  return { value: a.value.plus(b.value), source: a.source === b.source ? a.source : "period" };
}

export async function getPeriodSummary(brandIds: string[], range: DateRange): Promise<PeriodSummary> {
  const sources = activeSources();
  const days = daysBetween(range);
  const dayList = eachDay(range);
  const where = { brandId: { in: brandIds }, statDate: { gte: new Date(range.start), lte: new Date(range.end) }, source: { in: sources } };

  const [storeRows, adRows, periodRows, brandRows] = await Promise.all([
    prisma.storeDailyStat.findMany({ where }),
    prisma.adDailyStat.findMany({ where: { ...where, level: "campaign", breakdown: "" } }),
    prisma.periodStat.findMany({
      where: {
        brandId: { in: brandIds },
        basis: "DAILY_AVG",
        scope: { in: ["STORE", "SA", "GFA"] },
        periodStart: { gte: new Date(range.start) },
        periodEnd: { lte: new Date(range.end) },
        source: { in: sources },
      },
    }),
    prisma.brand.findMany({ where: { id: { in: brandIds } } }),
  ]);

  let lastCollectedAt: Date | null = null;
  const touch = (d: Date) => {
    if (!lastCollectedAt || d > lastCollectedAt) lastCollectedAt = d;
  };
  let usedDemo = false;

  // ── 스토어: 브랜드 × 날짜 × 숫자마다, 값이 있는 출처 중 우선순위가 가장 높은 것 하나만 (중복 합산 방지) ──
  // 예: 매출 · 결제건수는 API, 방문수 · 주문수는 API 에 없으므로 올린 파일에서 가져온다.
  const storeByDay = new Map<string, (typeof storeRows)[number][]>();
  for (const r of storeRows) {
    const k = `${r.brandId}|${iso(r.statDate)}`;
    storeByDay.set(k, [...(storeByDay.get(k) ?? []), r]);
  }
  for (const list of storeByDay.values()) list.sort((a, b) => PRIORITY[b.source] - PRIORITY[a.source]);
  const storeVal = (brandId: string, d: string, key: StoreKey) => {
    for (const r of storeByDay.get(`${brandId}|${d}`) ?? []) {
      const v = (r as unknown as Record<string, unknown>)[key];
      if (v !== null && v !== undefined) return { v: D(v as Decimal | number), row: r };
    }
    return null;
  };

  function storeMetric(brandId: string, key: StoreKey): MetricValue {
    const vals = dayList.map((d) => storeVal(brandId, d, key));
    if (vals.every((v) => v !== null)) {
      for (const x of vals) {
        touch(x!.row.collectedAt);
        if (x!.row.source === "DEMO") usedDemo = true;
      }
      return { value: vals.reduce((a, x) => a.plus(x!.v), D(0)), source: "daily" };
    }
    return periodMetric(brandId, "STORE", key);
  }

  function periodMetric(brandId: string, scope: string, key: string): MetricValue {
    const pieces = periodRows
      .filter((p) => p.brandId === brandId && p.scope === scope && (p.metrics as Record<string, string>)[key] !== undefined)
      .map((p) => ({ start: iso(p.periodStart), end: iso(p.periodEnd), row: p }));
    const tiled = tileRange(range, pieces);
    if (!tiled) return empty();
    let total = D(0);
    for (const t of tiled) {
      touch(t.row.collectedAt);
      if (t.row.source === "DEMO") usedDemo = true;
      total = total.plus(D((t.row.metrics as Record<string, string>)[key]).times(daysBetween(t)));
    }
    return { value: total, source: "period" };
  }

  function adMetric(brandId: string, platform: AdPlatformKey, key: (typeof AD_KEYS)[number]): MetricValue {
    const rows = adRows.filter((r) => r.brandId === brandId && r.platform === platform);
    if (rows.length) {
      rows.forEach((r) => touch(r.collectedAt));
      return { value: rows.reduce((a, r) => a.plus(D(r[key] as unknown as Decimal)), D(0)), source: "daily" };
    }
    if (platform === "META") return empty();
    return periodMetric(brandId, platform === "NAVER_SA" ? "SA" : "GFA", key === "conversionRevenue" ? "conversionRevenue" : key);
  }
  const PLATFORMS: AdPlatformKey[] = ["NAVER_SA", "NAVER_GFA", "META"];
  const brandAd = (b: string, key: "spend" | "conversionRevenue") =>
    brandAdTotal(Object.fromEntries(PLATFORMS.map((p) => [p, adMetric(b, p, key)])) as Record<AdPlatformKey, MetricValue>, expectedPlatforms(brandRows.find((x) => x.id === b)));

  // ── 브랜드별로 구한 뒤 합친다. 데이터가 없는 브랜드는 빼고 합산하고, 어떤 브랜드가 빠졌는지 기록한다 ──
  const hasData = new Set(brandIds.filter((b) => storeMetric(b, "grossSales").value !== null || PLATFORMS.some((p) => adMetric(b, p, "spend").value !== null)));
  const included = brandIds.filter((b) => hasData.has(b));
  const combine = (f: (b: string) => MetricValue): MetricValue =>
    included.length === 0 ? empty() : included.map(f).reduce((a, b) => addMV(a, b));

  const store = Object.fromEntries(STORE_KEYS.map((k) => [k, combine((b) => storeMetric(b, k))])) as PeriodSummary["store"];
  const sa = Object.fromEntries(AD_KEYS.map((k) => [k, combine((b) => adMetric(b, "NAVER_SA", k))])) as PeriodSummary["sa"];
  const gfa = Object.fromEntries(AD_KEYS.map((k) => [k, combine((b) => adMetric(b, "NAVER_GFA", k))])) as PeriodSummary["gfa"];
  // 메타는 하는 브랜드만 더한다 (안 하는 브랜드 때문에 '데이터 없음'이 되지 않게)
  const metaBrands = included.filter((b) => adMetric(b, "META", "spend").value !== null || expectedPlatforms(brandRows.find((x) => x.id === b)).includes("META"));
  const meta = Object.fromEntries(
    AD_KEYS.map((k) => [k, metaBrands.length ? metaBrands.map((b) => adMetric(b, "META", k)).reduce((a, c) => addMV(a, c)) : empty()]),
  ) as PeriodSummary["meta"];

  // 광고비 합계: 브랜드마다 '하는 광고'가 모두 있을 때만 (설정 › 브랜드)
  const totalAdSpend = combine((b) => brandAd(b, "spend").value);
  const adRevenueSimpleSum = combine((b) => brandAd(b, "conversionRevenue").value);
  const adMissing = [...new Set(included.flatMap((b) => brandAd(b, "spend").missing.map((p) => AD_PLATFORM_LABEL[p])))];
  const need = (...xs: MetricValue[]) => xs.every((x) => x.value !== null);
  const calcOr = (ok: boolean, f: () => Calc): Calc => (ok ? f() : fail("missing"));

  const derived: PeriodSummary["derived"] = {
    totalAdSpend,
    adRevenueSimpleSum,
    mer: calcOr(need(store.netSales, totalAdSpend), () => mer(store.netSales.value!, totalAdSpend.value!)),
    adCostRatio: calcOr(need(store.netSales, totalAdSpend), () => adCostRatio(totalAdSpend.value!, store.netSales.value!)),
    platformRoas: calcOr(need(adRevenueSimpleSum, totalAdSpend), () => roas(adRevenueSimpleSum.value!, totalAdSpend.value!)),
    saRoas: calcOr(need(sa.conversionRevenue, sa.spend), () => roas(sa.conversionRevenue.value!, sa.spend.value!)),
    gfaRoas: calcOr(need(gfa.conversionRevenue, gfa.spend), () => roas(gfa.conversionRevenue.value!, gfa.spend.value!)),
    metaRoas: calcOr(need(meta.conversionRevenue, meta.spend), () => roas(meta.conversionRevenue.value!, meta.spend.value!)),
    adMissing,
    conversionRate: calcOr(need(store.paymentCount, store.visits), () => pct(store.paymentCount.value!, store.visits.value!)),
    revenuePerPayment: calcOr(need(store.grossSales, store.paymentCount), () => div(store.grossSales.value!, store.paymentCount.value!)),
    netAfterAdSpend: need(store.netSales, totalAdSpend) ? store.netSales.value!.minus(totalAdSpend.value!) : null,
  };

  // ── 차트용 일별 시계열 (실측 일별 값만) ──
  const series = dayList.map((d) => {
    const pick = (k: StoreKey) => {
      const vs = included.map((b) => storeVal(b, d, k));
      return vs.length && vs.every((v) => v !== null) ? vs.reduce<number>((a, v) => a + v!.v.toNumber(), 0) : null;
    };
    const dayAds = adRows.filter((r) => iso(r.statDate) === d && hasData.has(r.brandId));
    return {
      date: d,
      grossSales: pick("grossSales"),
      netSales: pick("netSales"),
      adSpend: dayAds.length ? dayAds.reduce((a, r) => a + Number(r.spend), 0) : null,
      visits: pick("visits"),
    };
  });

  const storeMissingDays = Object.fromEntries(
    // 데이터가 있는 브랜드 기준. 모든 브랜드가 빠졌으면(하루라도 매출이 비어서) 고른 브랜드 전체 기준
    STORE_KEYS.map((k) => [k, dayList.filter((d) => (included.length ? included : brandIds).some((b) => storeVal(b, d, k) === null))]),
  ) as Record<StoreKey, string[]>;

  return { range, days, store, sa, gfa, meta, derived, series, lastCollectedAt, usedDemo, missingBrandIds: brandIds.filter((b) => !hasData.has(b)), storeMissingDays };
}
