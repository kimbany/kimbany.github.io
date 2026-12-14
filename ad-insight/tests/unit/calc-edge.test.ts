/** 경계 상황: 0 나눗셈, 음수, 수수료, Shapley 분해 */
import { describe, expect, it } from "vitest";
import { CALC_FAIL_LABEL, D, toFixedNumber } from "@/lib/calc/decimal";
import { shapleyMultiplicative } from "@/lib/calc/event";
import {
  adCostRatio,
  breakEvenRoas,
  contributionAfterAds,
  contributionBeforeAds,
  contributionMarginPct,
  cpa,
  cpc,
  ctr,
  cvr,
  maxCpa,
  maxCpc,
  mer,
  netSales,
  roas,
  targetRoasForMargin,
} from "@/lib/calc/metrics";
import { compareRange, resolvePreset, seoulToday, tileRange } from "@/lib/data/period";

describe("광고비 0원", () => {
  it("ROAS · MER · CPC · CPA 는 Infinity 대신 계산 불가", () => {
    for (const r of [roas(10000, 0), mer(10000, 0), cpc(0, 0), cpa(0, 0)]) {
      expect(r.ok).toBe(false);
      if (!r.ok) expect(CALC_FAIL_LABEL[r.reason]).toBe("계산 불가");
    }
  });
  it("광고비율은 0%", () => {
    expect(toFixedNumber(adCostRatio(0, 100000))).toBe(0);
  });
});

describe("전환 0건", () => {
  it("CPA 계산 불가, CVR 0%, ROAS 0%", () => {
    expect(cpa(50000, 0).ok).toBe(false);
    expect(toFixedNumber(cvr(0, 100))).toBe(0);
    expect(toFixedNumber(roas(0, 50000))).toBe(0);
  });
  it("노출 0 이면 CTR 계산 불가", () => {
    expect(ctr(0, 0).ok).toBe(false);
  });
});

describe("환불이 매출보다 큰 경우", () => {
  it("순매출이 음수로 그대로 표시되고 비율은 계산 불가", () => {
    const net = netSales(100000, 150000);
    expect(net.toNumber()).toBe(-50000);
    expect(adCostRatio(10000, net).ok).toBe(false);
    expect(contributionMarginPct(-10000, net).ok).toBe(false);
  });
  it("부분 환불은 그만큼만 차감", () => {
    expect(netSales(59800, 29900).toNumber()).toBe(29900);
  });
});

describe("공헌이익 · 손익분기", () => {
  it("시나노골드 2kg 예시: 24,900원, 공헌이익 7,470원 → 30%, 손익분기 333.3%", () => {
    const m = contributionMarginPct(7470, 24900);
    expect(toFixedNumber(m, 1)).toBe(30);
    expect(toFixedNumber(breakEvenRoas(D(7470).div(24900)), 1)).toBe(333.3);
  });
  it("공헌이익률 0 이하 → 손익분기 불가능", () => {
    const r = breakEvenRoas(0);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(CALC_FAIL_LABEL[r.reason]).toBe("손익분기 불가능");
    expect(breakEvenRoas(-0.1).ok).toBe(false);
  });
  it("광고비 비례 대행 수수료 15% 면 손익분기 ROAS 가 1.15배", () => {
    expect(toFixedNumber(breakEvenRoas(0.3, 0.15), 2)).toBe(383.33);
  });
  it("목표 이익률 10% → 필요 ROAS 500%", () => {
    expect(toFixedNumber(targetRoasForMargin(0.3, 0.1), 2)).toBe(500);
    expect(targetRoasForMargin(0.1, 0.1).ok).toBe(false);
  });
  it("광고비 차감 후 공헌이익: 수수료 반영", () => {
    const before = contributionBeforeAds(1000000, 500000, 200000); // 300,000
    expect(before.toNumber()).toBe(300000);
    expect(contributionAfterAds(before, 100000, { agencyFeeRate: 0.15 }).toNumber()).toBe(185000);
  });
  it("허용 최대 CPA · CPC", () => {
    const a = maxCpa(7470, 1470);
    expect(toFixedNumber(a)).toBe(6000);
    expect(toFixedNumber(maxCpc(a, 0.05))).toBe(300);
    expect(maxCpa(1000, 2000).ok).toBe(false);
    expect(maxCpc(a, 0).ok).toBe(false);
  });
});

describe("Shapley 분해 (방문수 × 전환율 × 객단가)", () => {
  it("요인 기여 합계 = 실제 매출 변화", () => {
    const before = [267, 0.0449, 26539];
    const after = [317.5, 0.0575, 23064];
    const parts = shapleyMultiplicative(before, after);
    const total = parts.reduce((a, b) => a.plus(b), D(0));
    const actual = D(after[0]).times(after[1]).times(after[2]).minus(D(before[0]).times(before[1]).times(before[2]));
    expect(total.minus(actual).abs().lt(1e-9)).toBe(true);
    expect(parts[2].isNegative()).toBe(true); // 객단가 하락은 마이너스 기여
  });
});

describe("Decimal 정밀도", () => {
  it("0.1 + 0.2 문제 없음", () => {
    expect(D(0.1).plus(0.2).toNumber()).toBe(0.3);
  });
});


describe("기간 · 한국 시간", () => {
  it("UTC 15시 = 한국 다음날 0시", () => {
    expect(seoulToday(new Date("2026-12-13T14:59:59Z"))).toBe("2026-12-13");
    expect(seoulToday(new Date("2026-12-13T15:00:00Z"))).toBe("2026-12-14");
  });
  it("최근 7일은 어제까지", () => {
    expect(resolvePreset("7d", "2026-12-14")).toEqual({ start: "2026-12-07", end: "2026-12-13" });
    expect(resolvePreset("lastMonth", "2026-12-14")).toEqual({ start: "2026-11-01", end: "2026-11-30" });
  });
  it("비교 기간", () => {
    const r = { start: "2026-12-07", end: "2026-12-13" };
    expect(compareRange(r, "previous")).toEqual({ start: "2026-11-30", end: "2026-12-06" });
    expect(compareRange({ start: "2026-03-31", end: "2026-03-31" }, "prevMonthSamePeriod")).toEqual({ start: "2026-02-28", end: "2026-02-28" });
  });
  it("기간 집계 조각으로 정확히 덮을 때만 사용", () => {
    const pieces = [
      { start: "2026-12-07", end: "2026-12-09" },
      { start: "2026-12-10", end: "2026-12-13" },
    ];
    expect(tileRange({ start: "2026-12-07", end: "2026-12-13" }, pieces)?.length).toBe(2);
    expect(tileRange({ start: "2026-12-06", end: "2026-12-13" }, pieces)).toBeNull();
    expect(tileRange({ start: "2026-12-07", end: "2026-12-12" }, pieces)).toBeNull();
  });
});
