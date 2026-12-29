import "server-only";
import { D, type Decimal } from "@/lib/calc/decimal";
import { prisma } from "@/lib/db/client";
import { activeSources } from "@/lib/data/mode";
import { expectedPlatforms, getPeriodSummary } from "@/lib/data/summary";
import { aggregateByProduct } from "@/lib/sync/commerce-aggregate";
import type { AdPlatformKey } from "@/lib/data/ad-platforms";
import type { AdNums, MetaAdFact, MetaSplit, NaverCampaignFact, PeriodFacts, PeriodSide } from "./period-verify";

const KEY = { NAVER_SA: "sa", NAVER_GFA: "gfa", META: "meta" } as const;

async function side(brandId: string, start: string, end: string, platforms: PeriodFacts["platforms"]): Promise<PeriodSide> {
  const [s, metaRows] = await Promise.all([
    getPeriodSummary([brandId], { start, end }),
    platforms.includes("META")
      ? prisma.adDailyStat.findMany({ where: { brandId, platform: "META", level: "campaign", breakdown: "", statDate: { gte: new Date(start), lte: new Date(end) } } })
      : Promise.resolve([]),
  ]);
  const ads: PeriodSide["ads"] = {};
  for (const k of platforms) {
    const m = s[KEY[k]];
    const ok = m.spend.value !== null;
    const v = (x: { value: Decimal | null }) => x.value ?? D(0);
    ads[k] = ok ? { spend: v(m.spend), revenue: v(m.conversionRevenue), purchases: v(m.conversions), clicks: v(m.clicks), impressions: v(m.impressions) } : null;
  }
  let metaSplit: MetaSplit | null = null;
  if (metaRows.length && metaRows.every((r) => r.clickConversions != null && r.viewConversions != null)) {
    const add = (k: "clickConversions" | "clickRevenue" | "viewConversions" | "viewRevenue") => metaRows.reduce((a, r) => a.plus(D(String(r[k] ?? 0))), D(0));
    metaSplit = { clickPurchases: add("clickConversions"), clickValue: add("clickRevenue"), viewPurchases: add("viewConversions"), viewValue: add("viewRevenue") };
  }
  return { start, end, ads, store: { sales: s.store.grossSales.value, orders: s.store.paymentCount.value, visits: s.store.visits.value }, metaSplit };
}

/** 보고 기간 · 비교 기간의 실제 숫자 (광고 · 자사몰) + 메타 광고별 합계 */
export async function loadPeriodFacts(
  brandId: string,
  cur: { start: string; end: string },
  prev: { start: string; end: string },
  rangeFrom: PeriodFacts["rangeFrom"],
): Promise<PeriodFacts> {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  const platforms = expectedPlatforms(brand ?? undefined);
  const naver = platforms.filter((k): k is Exclude<AdPlatformKey, "META"> => k !== "META");
  const range = { gte: new Date(cur.start), lte: new Date(cur.end) };
  const prevRange = { gte: new Date(prev.start), lte: new Date(prev.end) };
  const campWhere = (statDate: typeof range) => ({ brandId, platform: { in: naver }, level: "campaign", breakdown: "", statDate, source: { in: activeSources() } });
  const groupWhere = (statDate: typeof range) => ({ brandId, platform: "NAVER_SA" as const, level: "adgroup", breakdown: "", statDate, source: { in: activeSources() } });
  const [c, p, adRows, campRows, campPrevRows, orders, saAccounts, grpRows, grpPrevRows] = await Promise.all([
    side(brandId, cur.start, cur.end, platforms),
    side(brandId, prev.start, prev.end, platforms),
    platforms.includes("META")
      ? prisma.adDailyStat.findMany({ where: { brandId, platform: "META", level: "ad", breakdown: "", statDate: range, source: { in: activeSources() } } })
      : Promise.resolve([]),
    naver.length ? prisma.adDailyStat.findMany({ where: campWhere(range) }) : Promise.resolve([]),
    naver.length ? prisma.adDailyStat.findMany({ where: campWhere(prevRange) }) : Promise.resolve([]),
    prisma.commerceProductOrder.findMany({ where: { brandId, orderDay: range } }),
    platforms.includes("NAVER_SA") ? prisma.adAccount.findMany({ where: { brandId, platform: "NAVER_SA" } }) : Promise.resolve([]),
    platforms.includes("NAVER_SA") ? prisma.adDailyStat.findMany({ where: groupWhere(range) }) : Promise.resolve([]),
    platforms.includes("NAVER_SA") ? prisma.adDailyStat.findMany({ where: groupWhere(prevRange) }) : Promise.resolve([]),
  ]);
  // 검색광고 캠페인 종류 (WEB_SITE=파워링크, SHOPPING=쇼핑검색)
  const campaignList = saAccounts.length ? await prisma.campaign.findMany({ where: { adAccountId: { in: saAccounts.map((a) => a.id) } } }) : [];
  const typeById = new Map(campaignList.map((x) => [x.externalId, x.type ?? null]));
  const typeByName = new Map(campaignList.map((x) => [x.name, x.type ?? null]));
  // ID 로 → 이름으로(엑셀로 올린 숫자는 ID 대신 이름) → 이름에 '쇼핑' · '파워링크'가 있으면 그것으로
  const typeOf = (id: string | null | undefined, name: string | null | undefined) =>
    (id ? typeById.get(id) : undefined) ??
    (name ? typeByName.get(name) : undefined) ??
    (name && /쇼핑|shopping/i.test(name) ? "SHOPPING" : name && /파워\s*링크|powerlink/i.test(name) ? "WEB_SITE" : null);
  const group = (rows: typeof campRows) => {
    const camps = new Map<string, NaverCampaignFact>();
    for (const r of rows) {
      const k = `${r.platform}|${r.entityId}`;
      const t = r.platform === "NAVER_SA" ? (r.level === "adgroup" ? typeOf(r.parentId, r.parentName) : typeOf(r.entityId, r.entityName)) : null;
      const a = camps.get(k) ?? { name: r.entityName, parent: r.level === "adgroup" ? (r.parentName ?? undefined) : undefined, platform: r.platform as AdPlatformKey, kind: t === "WEB_SITE" ? "POWERLINK" : t === "SHOPPING" ? "SHOPPING" : t ? "OTHER" : null, spend: D(0), revenue: D(0), purchases: D(0), clicks: D(0), impressions: D(0) };
      const add = (x: Decimal, y: unknown) => x.plus(D(String(y ?? 0)));
      camps.set(k, { ...a, spend: add(a.spend, r.spend), revenue: add(a.revenue, r.conversionRevenue), purchases: add(a.purchases, r.conversions), clicks: add(a.clicks, r.clicks), impressions: add(a.impressions, r.impressions) });
    }
    return [...camps.values()];
  };
  const productSales = [
    ...aggregateByProduct(orders.map((o) => ({ productName: o.productName, status: o.status, quantity: o.quantity, totalPayment: o.totalPayment === null ? null : o.totalPayment.toString() }))),
  ].map(([name, v]) => ({ name, sales: v.gross, orders: D(v.payments) }));
  const by = new Map<string, MetaAdFact>();
  for (const r of adRows) {
    const a = by.get(r.entityId) ?? { name: r.entityName, campaign: r.parentName ?? null, spend: D(0), revenue: D(0), purchases: D(0), clicks: D(0), impressions: D(0) };
    const add = (x: Decimal, y: unknown) => x.plus(D(String(y ?? 0)));
    const n: AdNums = { spend: add(a.spend, r.spend), revenue: add(a.revenue, r.conversionRevenue), purchases: add(a.purchases, r.conversions), clicks: add(a.clicks, r.clicks), impressions: add(a.impressions, r.impressions) };
    by.set(r.entityId, { ...a, ...n });
  }
  return { brandName: brand?.name ?? brandId, platforms, cur: c, prev: p, metaAds: [...by.values()], naverCampaigns: group(campRows), naverCampaignsPrev: group(campPrevRows), naverAdgroups: group(grpRows), naverAdgroupsPrev: group(grpPrevRows),
    adgroupDays: { cur: new Set(grpRows.map((r) => r.statDate.toISOString().slice(0, 10))).size, prev: new Set(grpPrevRows.map((r) => r.statDate.toISOString().slice(0, 10))).size }, productSales, rangeFrom };
}
