/**
 * 데모 데이터 — 귤타민 홀리데이 세일 실제 보고서의 "집계값" (기획서 §28).
 * 여기 있는 숫자는 실제 보고서에서 옮긴 값이다. 이 값을 임의로 일별로 쪼개지 않는다.
 * 실제 값이 없는 항목(원가 · 주문 상세 등)은 이 파일에 넣지 않는다 → 화면에서 "미등록" 으로 보인다.
 */
import type { CampaignPerf, PeriodDailyAverage } from "../calc/event";

export const DEMO_BRAND_GYULTAMIN = "gyultamin";
export const DEMO_BRAND_MONFRUIT = "monfruit";

export const HOLIDAY_EVENT = {
  name: "홀리데이 세일",
  brand: DEMO_BRAND_GYULTAMIN,
  startDate: "2026-12-10",
  pre: { start: "2026-12-07", end: "2026-12-09", days: 3 },
  post: { start: "2026-12-10", end: "2026-12-13", days: 4 },
} as const;

export const HOLIDAY_PRE: PeriodDailyAverage = {
  label: "행사 전 (12/7~12/9) 일평균",
  start: "2026-12-07",
  end: "2026-12-09",
  days: 3,
  grossSales: 318473,
  netSales: 318473,
  paymentCount: 12,
  visits: 267,
  conversionRate: 4.49,
  sellerDiscount: 12000,
  sa: { spend: 114205, conversionRevenue: 180640, roas: 158, cpc: 999, ctr: 0.99, cvr: 6.12 },
  gfa: { spend: 48990, conversionRevenue: 123200, roas: 251, cpc: 412, ctr: 0.39, cvr: 3.64 },
};

export const HOLIDAY_POST: PeriodDailyAverage = {
  label: "행사 후 (12/10~12/13) 일평균",
  start: "2026-12-10",
  end: "2026-12-13",
  days: 4,
  grossSales: 420920,
  netSales: 390770,
  paymentCount: 18.25,
  visits: 317.5,
  conversionRate: 5.75,
  sellerDiscount: 33500,
  sa: { spend: 139812, conversionRevenue: 310350, roas: 222, cpc: 833, ctr: 0.43, cvr: 7.9 },
  gfa: { spend: 54257, conversionRevenue: 173920, roas: 321, cpc: 499, ctr: 0.78, cvr: 5.29 },
};

/** 일별 실제 총매출 (실측값) */
export const DAILY_GROSS_SALES: { date: string; value: number }[] = [
  { date: "2026-11-30", value: 96410 },
  { date: "2026-12-01", value: 56700 },
  { date: "2026-12-02", value: 174300 },
  { date: "2026-12-03", value: 110450 },
  { date: "2026-12-04", value: 103550 },
  { date: "2026-12-05", value: 153300 },
  { date: "2026-12-06", value: 87300 },
  { date: "2026-12-07", value: 262180 },
  { date: "2026-12-08", value: 390400 },
  { date: "2026-12-09", value: 302840 },
  { date: "2026-12-10", value: 567880 },
  { date: "2026-12-11", value: 264700 },
  { date: "2026-12-12", value: 520800 },
  { date: "2026-12-13", value: 330300 },
];

/** 12/7~12/13 검색광고 캠페인 (현재 ON) — 기간 합계 */
export const SA_CAMPAIGNS_1207_1213: CampaignPerf[] = [
  { name: "사과", spend: 279361, roas: 167, status: "ON" },
  { name: "샤인머스켓", spend: 177359, roas: 88, status: "ON" },
  { name: "체리", spend: 91288, roas: 33, status: "ON" },
  { name: "귤", spend: 71371, roas: 0, status: "ON" },
  { name: "레몬", spend: 38457, roas: 65, status: "ON" },
  { name: "전체상품", spend: 36303, roas: 953, status: "ON" },
];

/** 상품별 실제 판매금액 (기간 합계) */
export const PRODUCT_SALES: { product: string; preTotal: number; postTotal: number }[] = [
  { product: "블루베리", preTotal: 621730, postTotal: 836420 },
  { product: "시나노골드", preTotal: 275870, postTotal: 625600 },
  { product: "샤인머스켓", preTotal: 0, postTotal: 156600 },
  { product: "체리", preTotal: 0, postTotal: 58780 },
  { product: "레몬", preTotal: 47920, postTotal: 6280 },
  { product: "감귤", preTotal: 9900, postTotal: 0 },
];

export const AD_CHANGE_LOG: { date: string; type: string; description: string }[] = [
  { date: "2026-12-07", type: "PRODUCT_ADDED", description: "시나노골드 주력상품 추가" },
  { date: "2026-12-08", type: "PRODUCT_ADDED", description: "칠레산 체리 주력상품 추가" },
  { date: "2026-12-10", type: "EVENT_START", description: "홀리데이 세일 시작 및 검색광고 홍보문구 적용" },
];

/**
 * [샘플] 대행사가 보냈다고 가정한 설명 텍스트 — 실제 대행사 문구가 아님.
 * 대행사 검증 기능을 바로 체험할 수 있도록 데모에서만 쓴다.
 */
export const SAMPLE_AGENCY_TEXT = `[샘플 · 실제 대행사 문구 아님]
대표님 안녕하세요. 12월 2주차 광고 리포트 공유드립니다.

홀리데이 세일 시작 이후 매출이 32% 상승하며 행사 효과가 매우 크게 나타났습니다.
검색광고 ROAS는 158%에서 222%로 대폭 개선되었고, GFA ROAS도 321%로 매우 우수한 수준입니다.
광고 전환매출은 일평균 48만원으로 광고가 매출의 대부분을 견인하고 있습니다.
광고 효율이 좋은 만큼 다음 주 광고비를 30% 증액하는 것을 권장드립니다.
주력상품으로 추가한 시나노골드와 체리 모두 반응이 좋아 계속 운영하겠습니다.`;
