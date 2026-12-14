/**
 * 지표 정의 — formula(정확한 정의) + easy(광고를 몰라도 이해되는 설명).
 * 모든 KPI 툴팁 · AI 설명이 이 사전을 쓴다.
 */
export interface Term {
  name: string;
  formula: string;
  easy: string;
  /** 높을수록 좋은지 */
  higherIsBetter?: boolean;
}

export const GLOSSARY: Record<string, Term> = {
  grossSales: { name: "총매출", formula: "결제된 상품 금액 합계 (취소 · 환불 반영 전)", easy: "손님이 결제한 금액 전부예요. 나중에 취소된 것도 들어 있어요.", higherIsBetter: true },
  netSales: { name: "순매출", formula: "총판매금액 − 취소 · 환불 금액", easy: "취소 · 환불을 빼고 실제로 남은 매출이에요. 판단은 이 숫자로 하는 게 정확해요.", higherIsBetter: true },
  adSpend: { name: "총 광고비", formula: "검색광고(SA) + 디스플레이(GFA) 광고비", easy: "네이버에 낸 광고비 전부예요.", higherIsBetter: undefined },
  roas: { name: "ROAS (광고 수익률)", formula: "광고 전환매출 ÷ 광고비 × 100", easy: "광고비 1만원을 썼을 때 '광고 덕분에 팔렸다'고 네이버가 세는 금액이에요. 200%면 1만원 써서 2만원 팔렸다는 뜻. 단, 원가를 빼기 전이라 200%라도 손해일 수 있어요.", higherIsBetter: true },
  mer: { name: "MER (실매출 기준 효율)", formula: "전체 매출 ÷ 전체 광고비", easy: "광고 플랫폼 숫자 말고, 가게 전체 실제 매출을 광고비로 나눈 값이에요. 2배면 광고비 1만원당 실제 매출 2만원.", higherIsBetter: true },
  adCostRatio: { name: "광고비율", formula: "전체 광고비 ÷ 전체 순매출 × 100", easy: "번 돈 중 몇 %를 광고비로 쓰는지예요. 낮을수록 남는 게 많아요.", higherIsBetter: false },
  netAfterAdSpend: { name: "광고비 뺀 매출", formula: "순매출 − 광고비 (원가 차감 전)", easy: "매출에서 광고비만 뺀 금액이에요. 여기서 과일 원가 · 포장 · 택배비를 또 빼야 진짜 이익이에요.", higherIsBetter: true },
  contribution: { name: "공헌이익", formula: "순매출 − 상품원가 − 판매 관련 변동비 (− 광고비)", easy: "팔고 나서 원가 · 포장 · 배송 · 수수료까지 빼고 실제로 남는 돈이에요.", higherIsBetter: true },
  breakEvenRoas: { name: "손익분기 ROAS", formula: "100 ÷ 광고비 차감 전 공헌이익률", easy: "ROAS가 이 숫자보다 높아야 광고해서 이익이 남아요. 이익률 30%면 333%가 넘어야 본전이에요.", higherIsBetter: undefined },
  cpc: { name: "CPC (클릭당 비용)", formula: "광고비 ÷ 클릭수", easy: "광고를 한 번 누를 때마다 네이버에 내는 평균 금액이에요.", higherIsBetter: false },
  ctr: { name: "CTR (클릭률)", formula: "클릭수 ÷ 노출수 × 100", easy: "광고를 본 사람 100명 중 몇 명이 눌렀는지예요. 광고 문구 · 사진이 끌리는지 보여 줘요.", higherIsBetter: true },
  cvr: { name: "구매전환율", formula: "구매수 ÷ 방문(클릭)수 × 100", easy: "들어온 손님 100명 중 몇 명이 샀는지예요. 상품 · 가격 · 상세페이지 매력을 보여 줘요.", higherIsBetter: true },
  cpa: { name: "CPA (구매 1건당 광고비)", formula: "광고비 ÷ 구매전환수", easy: "광고로 주문 1건을 받는 데 든 광고비예요.", higherIsBetter: false },
  paymentCount: { name: "상품결제건수", formula: "상품주문번호 기준 결제 건수", easy: "한 주문에 상품 2개면 2건으로 세요. '주문건수'(주문번호 기준)와 달라요.", higherIsBetter: true },
  orderCount: { name: "주문건수", formula: "한 번에 결제한 묶음 = 1건 (같은 주문자 · 같은 주문 시각)", easy: "손님이 결제 버튼을 누른 횟수예요.", higherIsBetter: true },
  visits: { name: "방문수", formula: "스마트스토어 방문 분석 기준", easy: "가게(스토어)에 들어온 횟수예요.", higherIsBetter: true },
  revenuePerPayment: { name: "건당 매출", formula: "총매출 ÷ 상품결제건수", easy: "결제 1건에 평균 얼마짜리가 팔렸는지예요. 싼 옵션이 많이 팔리면 내려가요.", higherIsBetter: true },
  adRevenue: { name: "광고 전환매출", formula: "각 광고 플랫폼이 집계한 구매 전환매출", easy: "네이버 광고가 '내 덕분에 팔렸다'고 세는 매출이에요. 검색광고와 GFA가 같은 주문을 각자 셀 수 있어서 더하면 부풀려질 수 있어요.", higherIsBetter: true },
  sellerDiscount: { name: "판매자 부담 할인", formula: "판매자가 부담한 즉시할인 · 쿠폰", easy: "우리 돈으로 깎아 준 금액이에요. 매출이 늘어도 이게 더 크게 늘면 손해예요.", higherIsBetter: false },
};

export const VERDICT_TONE = { good: "good", bad: "bad", warn: "warn", neutral: "neutral" } as const;
