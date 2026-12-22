import "server-only";
import { D, type Decimal } from "@/lib/calc/decimal";
import { prisma } from "@/lib/db/client";
import { getPeriodSummary } from "@/lib/data/summary";
import type { MetaFacts, MetaReport, MetaWeekFacts } from "./meta-report";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** 보고서의 주마다: 메타 API(같은 캠페인 / 그 밖 캠페인) · 카페24 실제 숫자 */
export async function loadMetaFacts(brandId: string, rep: MetaReport): Promise<MetaFacts> {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  const names = new Set(rep.rows.map((r) => r.campaign).filter(Boolean));
  const first = await prisma.adDailyStat.findFirst({ where: { brandId, platform: "META", level: "campaign", breakdown: "" }, orderBy: { statDate: "asc" } });
  // 주마다 따로 읽되 한꺼번에 (순서대로 기다리면 느려서)
  const weeks: MetaWeekFacts[] = await Promise.all(rep.weeks.map(async (w): Promise<MetaWeekFacts> => {
    const rows = await prisma.adDailyStat.findMany({
      where: { brandId, platform: "META", level: "campaign", breakdown: "", statDate: { gte: new Date(w.start), lte: new Date(w.end) } },
    });
    const mine = rows.filter((r) => names.size === 0 || names.has(r.entityName ?? ""));
    const add = (xs: typeof rows, k: "spend" | "conversions" | "conversionRevenue" | "clicks" | "clickConversions" | "clickRevenue" | "viewConversions" | "viewRevenue") => xs.reduce((a, r) => a.plus(D(String(r[k] ?? 0))), D(0));
    const others = new Map<string, typeof rows>();
    for (const r of rows.filter((r) => !mine.includes(r))) others.set(r.entityName ?? r.entityId, [...(others.get(r.entityName ?? r.entityId) ?? []), r]);
    const s = await getPeriodSummary([brandId], { start: w.start, end: w.end });
    const val = (m: { value: Decimal | null }) => m.value;
    return {
      start: w.start,
      end: w.end,
      api: rows.length
        ? {
            spend: add(mine, "spend"),
            purchases: add(mine, "conversions"),
            value: add(mine, "conversionRevenue"),
            clicks: add(mine, "clicks"),
            days: new Set(rows.map((r) => iso(r.statDate))).size,
            // 한 줄이라도 나눠진 숫자가 없으면 합계를 내지 않는다 (빠진 날을 0 으로 치지 않게)
            split: mine.length && mine.every((r) => r.clickConversions !== null && r.viewConversions !== null)
              ? { clickPurchases: add(mine, "clickConversions"), clickValue: add(mine, "clickRevenue"), viewPurchases: add(mine, "viewConversions"), viewValue: add(mine, "viewRevenue") }
              : null,
          }
        : null,
      otherCampaigns: [...others].map(([name, xs]) => ({ name, spend: add(xs, "spend"), purchases: add(xs, "conversions"), value: add(xs, "conversionRevenue") })),
      store: { grossSales: val(s.store.grossSales), paidOrders: val(s.store.paymentCount), visits: val(s.store.visits) },
    };
  }));
  return { brandName: brand?.name ?? brandId, weeks, apiFirstDay: first ? iso(first.statDate) : null };
}
