import "server-only";
import { prisma } from "@/lib/db/client";
import { D } from "@/lib/calc/decimal";
import { type CampaignPerf, type PeriodDailyAverage, compareEvent } from "@/lib/calc/event";
import type { VerificationFacts } from "@/lib/agency/verify";
import { shortDate } from "@/lib/format";
import { activeSources, appMode } from "./mode";
import { addDays, daysBetween, seoulToday } from "./period";
import { getPeriodSummary } from "./summary";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export interface EventWindow {
  preStart: string;
  preEnd: string;
  postStart: string;
  postEnd: string;
  baselineStart?: string;
  baselineEnd?: string;
}

/** 기간 요약 → 일평균 집계 (없는 값은 넣지 않는다) */
async function periodAverage(brandId: string, start: string, end: string, label: string): Promise<PeriodDailyAverage | null> {
  const s = await getPeriodSummary([brandId], { start, end });
  const days = daysBetween({ start, end });
  const avg = (v: { value: import("decimal.js").default | null }) => (v.value === null ? undefined : v.value.div(days).toString());
  const gross = avg(s.store.grossSales);
  if (gross === undefined) return null;
  const sa = avg(s.sa.spend) !== undefined ? { spend: avg(s.sa.spend)!, conversionRevenue: avg(s.sa.conversionRevenue) ?? "0" } : undefined;
  const gfa = avg(s.gfa.spend) !== undefined ? { spend: avg(s.gfa.spend)!, conversionRevenue: avg(s.gfa.conversionRevenue) ?? "0" } : undefined;
  // 플랫폼 보고서의 CTR · CPC · CVR (기간 집계에 있으면 그대로)
  const extra = await prisma.periodStat.findMany({
    where: { brandId, periodStart: new Date(start), periodEnd: new Date(end), basis: "DAILY_AVG", scope: { in: ["SA", "GFA", "STORE"] }, source: { in: activeSources() } },
  });
  const m = (scope: string) => (extra.find((e) => e.scope === scope)?.metrics ?? {}) as Record<string, string>;
  if (sa) Object.assign(sa, { ctr: m("SA").ctr, cpc: m("SA").cpc, cvr: m("SA").cvr });
  if (gfa) Object.assign(gfa, { ctr: m("GFA").ctr, cpc: m("GFA").cpc, cvr: m("GFA").cvr });
  const conversionRate = s.derived.conversionRate.ok ? s.derived.conversionRate.value.toString() : m("STORE").conversionRate;
  return {
    label,
    start,
    end,
    days,
    grossSales: gross,
    netSales: avg(s.store.netSales) ?? gross,
    paymentCount: avg(s.store.paymentCount) ?? "0",
    visits: avg(s.store.visits) ?? "0",
    conversionRate,
    sellerDiscount: avg(s.store.sellerDiscount),
    sa,
    gfa,
  };
}

/**
 * 행사가 아직 진행 중이면 '행사 후'를 어제까지로 줄인다 (오늘 · 앞으로의 날짜는 숫자가 없으므로).
 * 행사가 아직 시작 전이면 notStarted.
 */
export function effectiveWindow(w: EventWindow, today = process.env.APP_TODAY ?? seoulToday()) {
  const yesterday = addDays(today, -1);
  const clipped = w.postEnd > yesterday;
  return { window: { ...w, postEnd: clipped ? yesterday : w.postEnd }, clipped, notStarted: w.postStart > yesterday, originalEnd: w.postEnd };
}

/** 비교가 안 될 때, 행사 전 · 후 각각 매출 숫자가 빠진 날짜 */
export async function eventDataGaps(brandId: string, w: EventWindow) {
  const eff = effectiveWindow(w);
  if (eff.notStarted) return { notStarted: true, pre: [] as string[], post: [] as string[] };
  const [pre, post] = await Promise.all([
    getPeriodSummary([brandId], { start: w.preStart, end: w.preEnd }),
    getPeriodSummary([brandId], { start: eff.window.postStart, end: eff.window.postEnd }),
  ]);
  return { notStarted: false, pre: pre.storeMissingDays.grossSales, post: post.storeMissingDays.grossSales };
}

export async function loadEventComparison(brandId: string, w: EventWindow) {
  const pre = await periodAverage(brandId, w.preStart, w.preEnd, `행사 전 (${shortDate(w.preStart)}~${shortDate(w.preEnd)}) 일평균`);
  const post = await periodAverage(brandId, w.postStart, w.postEnd, `행사 후 (${shortDate(w.postStart)}~${shortDate(w.postEnd)}) 일평균`);
  if (!pre || !post) return null;
  return compareEvent(pre, post);
}

export async function loadCampaignPerf(brandId: string, start: string, end: string): Promise<CampaignPerf[]> {
  const rows = await prisma.periodStat.findMany({
    where: { brandId, scope: "SA_CAMPAIGN", basis: "TOTAL", source: { in: activeSources() }, periodStart: { gte: new Date(start) }, periodEnd: { lte: new Date(end) } },
  });
  if (rows.length) {
    return rows.map((r) => {
      const m = r.metrics as Record<string, string>;
      return { name: r.entityName, spend: m.spend, roas: m.roas, status: (m.status as "ON" | "OFF") ?? "ON" };
    });
  }
  // API 로 수집된 일별 캠페인 통계가 있으면 합산 (OFF 캠페인도 광고비가 있으면 포함)
  const daily = await prisma.adDailyStat.findMany({
    where: { brandId, platform: "NAVER_SA", level: "campaign", breakdown: "", statDate: { gte: new Date(start), lte: new Date(end) }, source: { in: activeSources() } },
  });
  const by = new Map<string, { spend: ReturnType<typeof D>; rev: ReturnType<typeof D> }>();
  for (const r of daily) {
    const cur = by.get(r.entityName) ?? { spend: D(0), rev: D(0) };
    by.set(r.entityName, { spend: cur.spend.plus(D(r.spend)), rev: cur.rev.plus(D(r.conversionRevenue)) });
  }
  return [...by.entries()].map(([name, v]) => ({
    name,
    spend: v.spend.toString(),
    roas: v.spend.isZero() ? "0" : v.rev.div(v.spend).times(100).toString(),
  }));
}

/**
 * 행사(이벤트) 비교 기간이 있으면 행사 전 · 후를 비교하는 사실 묶음.
 * 없으면 fallbackRange(화면에서 고른 기간)의 캠페인 성과만 담는다 (전 · 후 비교는 null).
 */
export async function loadVerificationFacts(brandId: string, window?: Partial<EventWindow>, fallbackRange?: { start: string; end: string }): Promise<VerificationFacts | null> {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  if (!brand) return null;
  const promo = await prisma.promotion.findFirst({
    where: { brandId, source: { in: activeSources() } },
    orderBy: { startDate: "desc" },
  });
  const raw = { ...((promo?.comparison ?? {}) as Partial<EventWindow>), ...window } as EventWindow;
  if (!raw.preStart || !raw.postStart) return fallbackRange ? rangeFacts(brand.name, brandId, fallbackRange) : null;
  const eff = effectiveWindow(raw);
  if (eff.notStarted) return fallbackRange ? rangeFacts(brand.name, brandId, fallbackRange) : null;
  const cfg = eff.window;

  const comparison = await loadEventComparison(brandId, cfg);
  const campaignStart = cfg.preStart;
  const campaignEnd = cfg.postEnd;
  const campaigns = await loadCampaignPerf(brandId, campaignStart, campaignEnd);

  const productRows = await prisma.periodStat.findMany({
    where: { brandId, scope: "PRODUCT_SALES", basis: "TOTAL", source: { in: activeSources() } },
  });
  const names = [...new Set(productRows.map((r) => r.entityName))];
  const products = names
    .map((name) => {
      const pre = productRows.find((r) => r.entityName === name && iso(r.periodStart) === cfg.preStart && iso(r.periodEnd) === cfg.preEnd);
      const post = productRows.find((r) => r.entityName === name && iso(r.periodStart) === cfg.postStart && iso(r.periodEnd) === cfg.postEnd);
      if (!pre || !post) return null;
      return {
        name,
        preTotal: Number((pre.metrics as Record<string, string>).sales),
        preDays: daysBetween({ start: cfg.preStart, end: cfg.preEnd }),
        postTotal: Number((post.metrics as Record<string, string>).sales),
        postDays: daysBetween({ start: cfg.postStart, end: cfg.postEnd }),
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  const daily = await prisma.storeDailyStat.findMany({
    where: { brandId, source: { in: activeSources() }, grossSales: { not: null } },
    orderBy: { statDate: "asc" },
  });
  const changes = await prisma.campaignChange.findMany({ where: { brandId }, orderBy: { effectiveDate: "asc" } });
  const costCount = await prisma.productCostHistory.count({ where: { option: { product: { brandId } } } });
  const inventoryCount = await prisma.inventorySnapshot.count({ where: { product: { brandId } } });
  const offCampaigns = await prisma.campaign.count({ where: { adAccount: { brandId }, status: "OFF" } });

  return {
    brandName: brand.name,
    comparison,
    campaigns,
    campaignPeriod: { start: campaignStart, end: campaignEnd },
    eventEnd: raw.postEnd,
    products,
    dailySales: daily.map((d) => ({ date: iso(d.statDate), value: Number(d.grossSales) })),
    baseline: cfg.baselineStart && cfg.baselineEnd ? { start: cfg.baselineStart, end: cfg.baselineEnd } : undefined,
    changes: changes.map((c) => ({ date: iso(c.effectiveDate), description: c.description })),
    // 브랜드 전체 공헌이익률은 판매 구성(어떤 옵션이 팔렸는지)에 따라 달라진다.
    // 주문 상세 × 기간별 원가로 계산할 수 있을 때만 실제 값을 쓰고, 그 전에는 예시 이익률로 안내한다.
    marginRate: null,
    costRegistered: costCount > 0,
    exampleMarginRate: 0.3,
    hasInventoryData: inventoryCount > 0,
    hasOffCampaignData: offCampaigns > 0,
    isDemo: appMode() === "demo" && promo?.source === "DEMO",
  };
}

/** 행사 기간 없이, 고른 기간의 캠페인 성과만으로 만드는 사실 묶음 */
async function rangeFacts(brandName: string, brandId: string, range: { start: string; end: string }): Promise<VerificationFacts | null> {
  const campaigns = await loadCampaignPerf(brandId, range.start, range.end);
  const costCount = await prisma.productCostHistory.count({ where: { option: { product: { brandId } } } });
  return {
    brandName,
    comparison: null,
    campaigns,
    campaignPeriod: range,
    products: [],
    dailySales: [],
    changes: [],
    marginRate: null,
    costRegistered: costCount > 0,
    exampleMarginRate: 0.3,
    hasInventoryData: false,
    hasOffCampaignData: false,
    isDemo: false,
  };
}
