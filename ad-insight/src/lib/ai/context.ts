import "server-only";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { diagnoseEvent } from "@/lib/analysis/event-diagnosis";
import { campaignsBelowRoas } from "@/lib/calc/event";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import { type DateRange, compareRange, daysBetween } from "@/lib/data/period";
import { type FunnelPeriod, diagnoseFunnel } from "@/lib/analysis/funnel";
import { compareChannels } from "@/lib/data/channels";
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
        event: f.comparison
          ? { pre: f.comparison.pre.label, post: f.comparison.post.label, preRange: { start: f.comparison.pre.start, end: f.comparison.pre.end }, postRange: { start: f.comparison.post.start, end: f.comparison.post.end } }
          : null,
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
  // 단계별 진단: 행사가 있으면 행사 전 vs 행사 중, 없으면 고른 기간 vs 바로 앞 같은 길이 기간
  const ev = perBrand.find((b) => b?.event)?.event;
  const preR = ev ? ev.preRange : compareRange(range, "previous")!;
  const postR = ev ? ev.postRange : range;
  const snap = async (r: DateRange, label: string): Promise<FunnelPeriod> => {
    const x = await getPeriodSummary(brandIds, r);
    const sa = x.sa.impressions.value !== null && x.sa.clicks.value !== null && x.sa.spend.value !== null
      ? { impressions: x.sa.impressions.value.toString(), clicks: x.sa.clicks.value.toString(), spend: x.sa.spend.value.toString(), conversions: (x.sa.conversions.value ?? 0).toString(), revenue: (x.sa.conversionRevenue.value ?? 0).toString() }
      : null;
    return { label, start: r.start, end: r.end, days: daysBetween(r), sa, store: { visits: s(x.store.visits.value), payments: s(x.store.paymentCount.value), gross: s(x.store.grossSales.value) } };
  };
  const funnel = diagnoseFunnel(await snap(preR, ev ? "행사 전" : "이전 기간"), await snap(postR, ev ? "행사 중" : "선택 기간"));
  // 유입 경로별 비교 (업로드한 스마트스토어 통계가 있을 때만)
  const channels = (
    await Promise.all(
      brands.map(async (b) => {
        const c = await compareChannels(b.id, postR, preR);
        if (c.state === "empty") return null;
        if (c.state === "missing") return { brand: b.name, ok: false as const, missingDays: c.cur.ok ? [] : c.cur.missingDays.slice(0, 10) };
        return {
          brand: b.name,
          ok: true as const,
          range: { start: c.cur.start, end: c.cur.end },
          compare: c.prev?.ok ? { start: c.prev.start, end: c.prev.end } : null,
          summary: c.analysis.summary,
          findings: c.analysis.findings.map((f) => ({ level: f.level, title: f.title, checked: f.checked, conclusion: f.conclusion })),
          criteria: c.analysis.criteria,
        };
      }),
    )
  ).filter((x) => x !== null);

  return {
    period: range,
    connections,
    funnel,
    channels,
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
