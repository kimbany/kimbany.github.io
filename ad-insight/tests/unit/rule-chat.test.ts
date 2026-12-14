import { describe, expect, it } from "vitest";
import { ruleAnswer } from "@/lib/ai/rule-chat";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { diagnoseEvent } from "@/lib/analysis/event-diagnosis";
import { campaignsBelowRoas } from "@/lib/calc/event";
import { demoVerificationFacts } from "@/lib/demo/facts";

const f = demoVerificationFacts();
const ctx = {
  period: { start: "2026-12-01", end: "2026-12-13" },
  summary: { grossSales: "1", netSales: "1", adSpend: "1", adRevenueSimpleSum: "1", adCostRatioPct: "49.7", mer: "2.01" },
  dataSource: "데모",
  brandsDetail: [
    {
      brand: "귤타민",
      mustWatch: verifyAgencyReport("", f).mustWatch,
      campaigns: f.campaigns.map((c) => ({ name: c.name, spend: String(c.spend), roas: String(c.roas) })),
      lowCampaigns: campaignsBelowRoas(f.campaigns).campaigns.map((c) => c.name),
      lowCampaignSpend: "378475",
      eventDiagnosis: diagnoseEvent(f)!.answers.map((a) => ({ q: a.question, a: a.answer, confidence: a.confidence })),
      costRegistered: false,
    },
  ],
};

describe("규칙 기반 채팅", () => {
  it("광고비 낭비 질문 → 낮은 캠페인", () => {
    const a = ruleAnswer("이번 주에 광고비가 가장 많이 낭비된 상품은?", ctx);
    expect(a.answer).toContain("샤인머스켓");
    expect(a.links[0].href).toBe("/sa");
  });
  it("행사 질문 → 이벤트 진단", () => {
    expect(ruleAnswer("홀리데이 행사 전후 비교해 줘", ctx).links[0].href).toBe("/events");
  });
  it("원가 미등록 → 필요한 데이터 안내", () => {
    expect(ruleAnswer("어제 광고 왜 이렇게 안 좋았어?", ctx).neededData.length).toBeGreaterThan(0);
  });
});

describe("규칙 답변: 무엇을 · 어떤 기준으로 확인했는지", () => {
  it("답마다 확인한 것 · 기준 · 결론이 있다", () => {
    for (const q of ["광고비 낭비 줄이려면?", "광고비 2배 늘리면?", "왜 안 좋아?"]) {
      const a = ruleAnswer(q, ctx);
      expect(a.checked.length).toBeGreaterThan(0);
      expect(a.criteria.length).toBeGreaterThan(0);
      expect(a.conclusion).not.toBe("");
    }
  });
});
