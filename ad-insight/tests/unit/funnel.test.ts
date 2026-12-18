import { describe, expect, it } from "vitest";
import { diagnoseFunnel, type FunnelPeriod } from "@/lib/analysis/funnel";
import { ruleAnswer } from "@/lib/ai/rule-chat";

const p = (label: string, start: string, end: string, sa: FunnelPeriod["sa"], visits: string | null, payments: string, gross: string): FunnelPeriod => ({
  label, start, end, days: 7, sa, store: { visits, payments, gross },
});
const sa = (impressions: number, clicks: number, conversions: number) => ({ impressions: String(impressions), clicks: String(clicks), spend: String(clicks * 500), conversions: String(conversions), revenue: String(conversions * 30000) });

describe("단계별 진단 (광고 쪽 vs 상세페이지 · 가게 쪽)", () => {
  it("광고 전환율만 떨어지고 가게 전체 구매전환율은 그대로면 '광고 쪽'", () => {
    const r = diagnoseFunnel(p("전", "2026-12-01", "2026-12-07", sa(10000, 300, 30), "2000", "60", "1800000"), p("후", "2026-12-08", "2026-12-14", sa(10000, 300, 15), "2000", "58", "1740000"));
    expect(r.verdict).toBe("광고 쪽");
    expect(r.findings.join(" ")).toContain("살 사람");
  });
  it("가게 전체 구매전환율이 떨어지면 '상세페이지 · 가게 쪽'", () => {
    const r = diagnoseFunnel(p("전", "2026-12-01", "2026-12-07", sa(10000, 300, 30), "2000", "60", "1800000"), p("후", "2026-12-08", "2026-12-14", sa(10000, 300, 14), "2000", "30", "900000"));
    expect(r.verdict).toBe("상세페이지 · 가게 쪽");
  });
  it("클릭률이 떨어지면 광고 문구 · 순위 문제로 본다", () => {
    const r = diagnoseFunnel(p("전", "2026-12-01", "2026-12-07", sa(10000, 300, 30), "2000", "60", "1800000"), p("후", "2026-12-08", "2026-12-14", sa(10000, 150, 15), "2000", "60", "1800000"));
    expect(r.verdict).toBe("광고 쪽");
    expect(r.findings[0]).toContain("클릭률");
  });
  it("방문수가 없으면 가게 쪽은 판단하지 않고, 채우는 법을 알려 준다", () => {
    const r = diagnoseFunnel(p("전", "2026-12-01", "2026-12-07", null, null, "60", "1800000"), p("후", "2026-12-08", "2026-12-14", null, null, "60", "1800000"));
    expect(r.verdict).toBe("판단 불가");
    const visit = r.needed.find((n) => n.what.includes("방문수"))!;
    expect(visit.how).toContain("데이터 관리");
    expect(visit.supported).toBe(true);
    expect(r.needed.some((n) => !n.supported)).toBe(true);
  });
  it("'광고 문제인지 상세페이지 문제인지' 질문은 단계별 진단으로 답한다", () => {
    const funnel = diagnoseFunnel(p("행사 전", "2026-12-01", "2026-12-07", sa(10000, 300, 30), "2000", "60", "1800000"), p("행사 중", "2026-12-08", "2026-12-14", sa(10000, 300, 14), "2000", "30", "900000"));
    const a = ruleAnswer("홀리데이 행사 전후 전환율 보면 광고의 문제인지 상세페이지 문제인지 파악할 수 있어?", {
      period: { start: "2026-12-08", end: "2026-12-14" },
      summary: { grossSales: "1", netSales: "1", adSpend: "1", adRevenueSimpleSum: "1", adCostRatioPct: "10", mer: "10" },
      dataSource: "",
      brandsDetail: [{ brand: "귤타민", mustWatch: [], campaigns: [], lowCampaigns: [], lowCampaignSpend: "0", eventDiagnosis: [], costRegistered: true }],
      funnel,
    });
    expect(a.conclusion).toContain("상세페이지 · 가게 쪽");
    expect(a.facts.some((f) => f.includes("스토어 구매전환율"))).toBe(true);
    expect(a.neededData.every((n) => n.includes("채우는 법"))).toBe(true);
  });
});
