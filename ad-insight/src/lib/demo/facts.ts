/** 데모 데이터로 대행사 검증용 사실(facts)을 만든다 — 테스트 · DB 없는 미리보기용 */
import { compareEvent } from "../calc/event";
import type { VerificationFacts } from "../agency/verify";
import {
  AD_CHANGE_LOG,
  DAILY_GROSS_SALES,
  HOLIDAY_POST,
  HOLIDAY_PRE,
  PRODUCT_SALES,
  SA_CAMPAIGNS_1207_1213,
} from "./holiday";

export function demoVerificationFacts(): VerificationFacts {
  return {
    brandName: "귤타민",
    comparison: compareEvent(HOLIDAY_PRE, HOLIDAY_POST),
    campaigns: SA_CAMPAIGNS_1207_1213,
    campaignPeriod: { start: "2026-12-07", end: "2026-12-13" },
    products: PRODUCT_SALES.map((p) => ({ name: p.product, preTotal: p.preTotal, preDays: 3, postTotal: p.postTotal, postDays: 4 })),
    dailySales: DAILY_GROSS_SALES,
    baseline: { start: "2026-11-30", end: "2026-12-06" },
    changes: AD_CHANGE_LOG,
    marginRate: null,
    exampleMarginRate: 0.3,
    hasInventoryData: false,
    hasOffCampaignData: false,
    isDemo: true,
  };
}
