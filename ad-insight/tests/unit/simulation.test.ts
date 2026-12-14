import { describe, expect, it } from "vitest";
import { reverseTarget, simulate, withEfficiency } from "@/lib/calc/simulation";

const base = { dailyAdSpend: 100000, avgCpc: 1000, clickToVisitPct: 100, organicVisits: 100, cvrPct: 5, aov: 30000, costRatePct: 50, feePct: 6, shippingPerOrder: 3500, discountPct: 0, targetMarginPct: 10 };

describe("시뮬레이션", () => {
  it("기본 계산", () => {
    const o = simulate(base);
    expect(o.clicks.toNumber()).toBe(100);
    expect(o.orders.toNumber()).toBe(10);
    expect(o.dailySales.toNumber()).toBe(300000);
    expect(o.roas.ok && o.roas.value.toNumber()).toBe(150);
  });
  it("광고비 0원이면 ROAS · MER 계산 불가", () => {
    const o = simulate({ ...base, dailyAdSpend: 0 });
    expect(o.roas.ok).toBe(false);
    expect(o.mer.ok).toBe(false);
  });
  it("보수적 시나리오는 증액 시 CPC 가 오른다", () => {
    const up = { ...base, dailyAdSpend: 120000 };
    expect(withEfficiency(base, up, "conservative").avgCpc).toBeCloseTo(1200);
    expect(withEfficiency(base, up, "base").avgCpc).toBeCloseTo(1100);
    expect(withEfficiency(base, up, "optimistic").avgCpc).toBe(1000);
  });
  it("목표 매출 역산", () => {
    const r = reverseTarget(base, 600000)!;
    expect(r.orders.toNumber()).toBe(20);
    expect(r.visits.toNumber()).toBe(400);
    expect(r.needAdSpend.toNumber()).toBe(300000);
    expect(r.feasible).toBe(false);
  });
});

import { decomposeSales } from "@/lib/calc/decompose";
describe("매출 변화 나누기", () => {
  it("요소 기여 합 = 실제 변화", () => {
    const r = decomposeSales({ visits: 1000, payments: 30, sales: 900000 }, { visits: 1300, payments: 36, sales: 1008000 })!;
    expect(r.visits.plus(r.cvr).plus(r.aov).toNumber()).toBeCloseTo(r.total.toNumber(), 6);
    expect(r.total.toNumber()).toBe(108000);
  });
  it("방문 · 결제가 0이면 계산하지 않음", () => {
    expect(decomposeSales({ visits: 0, payments: 0, sales: 0 }, { visits: 10, payments: 1, sales: 1 })).toBeNull();
  });
});
