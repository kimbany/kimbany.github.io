import { describe, expect, it } from "vitest";
import { evaluateAlerts, type AlertInput } from "@/lib/alerts/evaluate";
import { SA_CAMPAIGNS_1207_1213 } from "@/lib/demo/holiday";

const base: AlertInput = {
  brandName: "귤타민",
  rangeKey: "2026-12-07~2026-12-13",
  grossSales: 2_000_000,
  netSales: 1_900_000,
  adSpend: 900_000,
  adRevenueSimpleSum: 2_500_000,
  dailySales: [],
  dailyAdSpend: [],
  campaigns: [],
  marginRate: null,
  failedSyncJobs: 0,
  hasInventory: false,
  hasHourlyBudget: false,
  hasRefundData: false,
  hasDiscountSchedule: false,
};

describe("알림 규칙", () => {
  it("광고비 비율 · 광고매출 초과", () => {
    const r = evaluateAlerts(base, []);
    expect(r.alerts.map((a) => a.ruleKind)).toEqual(expect.arrayContaining(["AD_RATIO_OVER", "AD_REVENUE_OVER_SALES"]));
    expect(r.alerts.find((a) => a.ruleKind === "AD_RATIO_OVER")!.severity).toBe("URGENT");
  });
  it("꺼 둔 규칙은 알림 없음", () => {
    const r = evaluateAlerts(base, [{ kind: "AD_RATIO_OVER", enabled: false, params: {} }]);
    expect(r.alerts.some((a) => a.ruleKind === "AD_RATIO_OVER")).toBe(false);
  });
  it("ROAS 0% 캠페인 → 돈만 쓰고 판매 0건 (샤인머스켓)", () => {
    const r = evaluateAlerts({ ...base, campaigns: SA_CAMPAIGNS_1207_1213 }, []);
    const z = r.alerts.filter((a) => a.ruleKind === "ZERO_CONV_SPEND");
    expect(z.length).toBeGreaterThan(0);
    expect(z.every((a) => a.title.includes("0건"))).toBe(true);
  });
  it("원가가 없으면 손익분기 알림 대신 '데이터 필요'", () => {
    const r = evaluateAlerts({ ...base, campaigns: SA_CAMPAIGNS_1207_1213 }, []);
    expect(r.alerts.some((a) => a.ruleKind === "ROAS_BELOW_BREAKEVEN")).toBe(false);
    expect(r.needsData.some((n) => n.kind === "ROAS_BELOW_BREAKEVEN")).toBe(true);
  });
  it("원가가 있으면 손익분기 미달 캠페인 알림", () => {
    const r = evaluateAlerts({ ...base, campaigns: [{ name: "A", spend: 100000, roas: 200 }], marginRate: 0.3 }, []);
    expect(r.alerts.some((a) => a.ruleKind === "ROAS_BELOW_BREAKEVEN")).toBe(true);
  });
  it("매출 급감 · 중복 방지 키", () => {
    const days = ["01", "02", "03", "04", "05"].map((d, i) => ({ date: `2026-12-${d}`, value: i === 4 ? 300_000 : 1_000_000 }));
    const r = evaluateAlerts({ ...base, dailySales: days }, []);
    const a = r.alerts.find((x) => x.ruleKind === "SALES_DROP")!;
    expect(a.dedupeKey).toBe("SALES_DROP|2026-12-05|2026-12-07~2026-12-13");
    expect(evaluateAlerts({ ...base, dailySales: days }, []).alerts.find((x) => x.ruleKind === "SALES_DROP")!.dedupeKey).toBe(a.dedupeKey);
  });
});

describe("알림: 무엇을 · 어떤 기준으로 확인했는지", () => {
  it("모든 알림에 확인한 것과 판정 기준이 붙는다", () => {
    const base2 = {
      brandName: "귤타민", rangeKey: "2026-11-01~2026-11-30", grossSales: "6436800", netSales: "5840030", adSpend: "5562607", adRevenueSimpleSum: "9000000",
      dailySales: [], dailyAdSpend: [], campaigns: [{ name: "A", spend: 50000, roas: 0 }], marginRate: null, failedSyncJobs: 1,
      hasInventory: false, hasHourlyBudget: false, hasRefundData: false, hasDiscountSchedule: false,
    } satisfies AlertInput;
    const r = evaluateAlerts(base2, []);
    expect(r.alerts.length).toBeGreaterThanOrEqual(4);
    for (const a of r.alerts) {
      expect(a.checked).toBeTruthy();
      expect(a.criterion).toBeTruthy();
    }
    expect(r.alerts.find((a) => a.ruleKind === "AD_RATIO_OVER")!.criterion).toContain("30%");
  });
});
