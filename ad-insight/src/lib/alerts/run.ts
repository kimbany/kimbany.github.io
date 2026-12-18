import "server-only";
import { prisma } from "@/lib/db/client";
import type { DateRange } from "@/lib/data/period";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import { getPeriodSummary } from "@/lib/data/summary";
import { evaluateAlerts } from "./evaluate";

/** 브랜드별로 규칙을 평가해 Alert 를 저장한다 (같은 dedupeKey 는 한 번만). 외부 발송은 하지 않는다. */
export async function runAlerts(brandIds: string[], range: DateRange) {
  const out: { brandId: string; created: number; needsData: { kind: string; label: string; need: string }[] }[] = [];
  for (const brandId of brandIds) {
    const brand = await prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) continue;
    const s = await getPeriodSummary([brandId], range);
    if (s.missingBrandIds.includes(brandId)) {
      out.push({ brandId, created: 0, needsData: [{ kind: "ALL", label: "모든 알림", need: "이 브랜드의 매출 · 광고 데이터" }] });
      continue;
    }
    const facts = await loadVerificationFacts(brandId, undefined, range);
    const rules = await prisma.alertRule.findMany({ where: { brandId } });
    const failedSyncJobs = await prisma.syncJob.count({ where: { brandId, status: "FAILED", finishedAt: { gte: new Date(Date.now() - 2 * 86400_000) } } });
    const r = evaluateAlerts(
      {
        brandName: brand.name,
        rangeKey: `${range.start}~${range.end}`,
        grossSales: s.store.grossSales.value,
        netSales: s.store.netSales.value,
        adSpend: s.derived.totalAdSpend.value,
        adRevenueSimpleSum: s.derived.adRevenueSimpleSum.value,
        dailySales: s.series.map((x) => ({ date: x.date, value: x.grossSales })),
        dailyAdSpend: s.series.map((x) => ({ date: x.date, value: x.adSpend })),
        campaigns: facts?.campaigns ?? [],
        campaignPeriod: facts?.campaignPeriod ? `${facts.campaignPeriod.start}~${facts.campaignPeriod.end}` : undefined,
        marginRate: facts?.marginRate ?? null,
        failedSyncJobs,
        hasInventory: false,
        hasHourlyBudget: false,
        hasRefundData: false,
        hasDiscountSchedule: false,
      },
      rules.map((x) => ({ kind: x.kind, enabled: x.enabled, params: (x.params ?? {}) as Record<string, number> })),
    );
    let created = 0;
    for (const a of r.alerts) {
      const exists = await prisma.alert.findUnique({ where: { brandId_dedupeKey: { brandId, dedupeKey: a.dedupeKey } } });
      if (exists) continue;
      await prisma.alert.create({ data: { brandId, ...a } });
      created++;
    }
    out.push({ brandId, created, needsData: r.needsData });
  }
  return out;
}
