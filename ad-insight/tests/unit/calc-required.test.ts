/** 기획서 §29 필수 검증 기준 — 데모 데이터로 계산 결과가 정확히 나오는지 확인 */
import { describe, expect, it } from "vitest";
import { toFixedNumber } from "@/lib/calc/decimal";
import { campaignsBelowRoas, compareEvent, dailyAverageGrowth } from "@/lib/calc/event";
import { breakEvenRoas } from "@/lib/calc/metrics";
import {
  HOLIDAY_POST,
  HOLIDAY_PRE,
  PRODUCT_SALES,
  SA_CAMPAIGNS_1207_1213,
} from "@/lib/demo/holiday";

const cmp = compareEvent(HOLIDAY_PRE, HOLIDAY_POST);
const product = (name: string) => PRODUCT_SALES.find((p) => p.product === name)!;

describe("§29 필수 검증 — 홀리데이 세일 데모", () => {
  it("행사 전 일평균 광고비 163,195원", () => {
    expect(cmp.preAds.totalSpend.toNumber()).toBe(163195);
  });
  it("행사 후 일평균 광고비 194,069원", () => {
    expect(cmp.postAds.totalSpend.toNumber()).toBe(194069);
  });
  it("행사 후 일평균 순매출 390,770원", () => {
    expect(Number(HOLIDAY_POST.netSales)).toBe(390770);
  });
  it("행사 후 순매출 대비 광고비 약 49.7%", () => {
    expect(toFixedNumber(cmp.postAds.adCostRatio, 1)).toBe(49.7);
  });
  it("행사 후 순매출 기준 MER 약 2.01배", () => {
    expect(toFixedNumber(cmp.postAds.merNet, 2)).toBe(2.01);
  });
  it("행사 후 광고비 차감 잔액 196,701원", () => {
    expect(cmp.postAds.netAfterAdSpend.toNumber()).toBe(196701);
  });
  it("행사 후 SA+GFA 전환매출 단순 합계 484,270원", () => {
    expect(cmp.postAds.conversionRevenueSimpleSum.toNumber()).toBe(484270);
  });
  it("광고 전환매출 합계와 실제 총매출 차이 63,350원 (경고 발생)", () => {
    expect(cmp.postAds.conversionRevenueOverGross.toNumber()).toBe(63350);
    expect(cmp.postAds.conversionRevenueExceedsSales).toBe(true);
  });
  it("총매출 증가율 약 32.2%", () => {
    expect(toFixedNumber(cmp.grossSalesChange, 1)).toBe(32.2);
  });
  it("순매출 증가율 약 22.7%", () => {
    expect(toFixedNumber(cmp.netSalesChange, 1)).toBe(22.7);
  });
  it("상품결제건수 증가율 약 52.1%", () => {
    expect(toFixedNumber(cmp.paymentCountChange, 1)).toBe(52.1);
  });
  it("상품결제 건당 매출 감소율 약 13.1%", () => {
    expect(toFixedNumber(cmp.revenuePerPaymentChange, 1)).toBe(-13.1);
  });
  it("블루베리 일평균 매출 증가율 약 0.9%", () => {
    const p = product("블루베리");
    expect(toFixedNumber(dailyAverageGrowth(p.preTotal, 3, p.postTotal, 4), 1)).toBe(0.9);
  });
  it("시나노골드 일평균 매출 증가율 약 70.1%", () => {
    const p = product("시나노골드");
    expect(toFixedNumber(dailyAverageGrowth(p.preTotal, 3, p.postTotal, 4), 1)).toBe(70.1);
  });
  it("ROAS 100% 미만 캠페인 광고비 합계 378,475원", () => {
    const r = campaignsBelowRoas(SA_CAMPAIGNS_1207_1213, 100);
    expect(r.spendSum.toNumber()).toBe(378475);
    expect(r.campaigns.map((c) => c.name)).toEqual(["샤인머스켓", "체리", "귤", "레몬"]);
  });
  it("공헌이익률 30% 일 때 손익분기 ROAS 333.33%", () => {
    expect(toFixedNumber(breakEvenRoas(0.3), 2)).toBe(333.33);
  });
  it("행사 전 매출이 0원인 상품은 증가율을 계산하지 않는다 (샤인머스켓)", () => {
    const p = product("샤인머스켓");
    const r = dailyAverageGrowth(p.preTotal, 3, p.postTotal, 4);
    expect(r.ok).toBe(false);
  });
});
