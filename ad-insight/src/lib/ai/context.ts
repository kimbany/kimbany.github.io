import "server-only";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { diagnoseEvent } from "@/lib/analysis/event-diagnosis";
import { campaignsBelowRoas } from "@/lib/calc/event";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import type { DateRange } from "@/lib/data/period";
import { getPeriodSummary } from "@/lib/data/summary";
import { prisma } from "@/lib/db/client";

const s = (v: { toString(): string } | null | undefined) => (v === null || v === undefined ? null : v.toString());

/** AI 에 넘길 사실 묶음 — 모두 백엔드 계산값. 개인정보 · 인증정보 없음 */
export async function buildAiContext(brandIds: string[], range: DateRange) {
  const brands = await prisma.brand.findMany({ where: { id: { in: brandIds } } });
  const sum = await getPeriodSummary(brandIds, range);
  const perBrand = await Promise.all(
    brandIds.map(async (id) => {
      const f = await loadVerificationFacts(id, undefined, range);
      if (!f) return null;
      const v = verifyAgencyReport("", f);
      const d = diagnoseEvent(f);
      return {
        brand: f.brandName,
        event: f.comparison ? { pre: f.comparison.pre.label, post: f.comparison.post.label } : null,
        mustWatch: v.mustWatch.map((w) => ({ title: w.title, easy: w.easy, evidence: w.evidence })),
        campaigns: f.campaigns.map((c) => ({ name: c.name, spend: s(c.spend as never), roas: s(c.roas as never) })),
        lowCampaigns: campaignsBelowRoas(f.campaigns).campaigns.map((c) => c.name),
        lowCampaignSpend: campaignsBelowRoas(f.campaigns).spendSum.toString(),
        eventDiagnosis: d?.answers.map((a) => ({ q: a.question, a: a.answer, confidence: a.confidence, needed: (a.needed ?? []).map((x) => `${x.what} (${x.where})`) })) ?? [],
        products: f.products,
        costRegistered: !!f.costRegistered,
      };
    }),
  );
  // 실제 연결 상태 (답변의 '더 필요한 데이터'를 지어내지 않도록)
  const creds = await prisma.apiCredential.findMany({ where: { brandId: { in: brandIds }, lastTestOk: true } });
  const connections = {
    commerce: creds.some((c) => c.kind === "NAVER_COMMERCE"),
    searchAd: creds.some((c) => c.kind === "NAVER_SEARCHAD"),
    gfa: sum.gfa.spend.value !== null,
    visits: sum.store.visits.value !== null,
  };
  return {
    period: range,
    connections,
    brands: brands.map((b) => b.name),
    summary: {
      grossSales: s(sum.store.grossSales.value),
      netSales: s(sum.store.netSales.value),
      adSpend: s(sum.derived.totalAdSpend.value),
      adRevenueSimpleSum: s(sum.derived.adRevenueSimpleSum.value),
      adCostRatioPct: sum.derived.adCostRatio.ok ? sum.derived.adCostRatio.value.toFixed(1) : null,
      mer: sum.derived.mer.ok ? sum.derived.mer.value.toFixed(2) : null,
      missingBrands: sum.missingBrandIds,
    },
    brandsDetail: perBrand.filter(Boolean),
    dataSource: sum.usedDemo ? "데모 데이터(귤타민 홀리데이 이벤트 실제 보고서 집계값) 포함" : "연동 · 업로드 데이터",
  };
}
export type AiContext = Awaited<ReturnType<typeof buildAiContext>>;
