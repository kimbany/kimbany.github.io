/**
 * 기본 알림 규칙 (기획서 §22). 수치는 설정 화면에서 바꿀 수 있다.
 * label 과 easy 는 광고를 모르는 사람도 이해할 수 있게 쓴다.
 */
export interface AlertRuleDef {
  kind: string;
  label: string;
  easy: string;
  params: Record<string, number>;
}

export const DEFAULT_ALERT_RULES: AlertRuleDef[] = [
  { kind: "SPEND_SPIKE", label: "광고비 급증", easy: "광고비가 최근 평균보다 크게 늘었어요", params: { pct: 30, lookbackDays: 7 } },
  { kind: "SALES_DROP", label: "매출 급감", easy: "매출이 최근 평균보다 크게 줄었어요", params: { pct: 30, lookbackDays: 7 } },
  { kind: "CVR_DROP", label: "구매전환율 급락", easy: "들어온 손님 중 사는 비율이 뚝 떨어졌어요", params: { pointDrop: 1.5 } },
  { kind: "CPC_SPIKE", label: "클릭당 비용 급등", easy: "광고 한 번 눌릴 때 드는 돈이 갑자기 올랐어요", params: { pct: 30 } },
  { kind: "CTR_DROP", label: "클릭률 급락", easy: "광고를 보고도 누르는 사람이 확 줄었어요", params: { pct: 30 } },
  { kind: "ROAS_BELOW_BREAKEVEN", label: "손익분기 미달", easy: "광고로 팔아도 원가 · 광고비 빼면 손해인 상태예요", params: {} },
  { kind: "ZERO_CONV_SPEND", label: "돈만 쓰고 판매 0건", easy: "광고비를 꽤 썼는데 하나도 안 팔렸어요", params: { minSpend: 30000 } },
  { kind: "AD_RATIO_OVER", label: "매출 대비 광고비 과다", easy: "번 돈에 비해 광고비 비중이 너무 커요", params: { maxPct: 30 } },
  { kind: "AD_REVENUE_OVER_SALES", label: "광고 매출 > 실제 매출", easy: "광고 쪽이 말하는 매출이 실제 가게 매출보다 커요. 중복으로 세었을 수 있어요", params: {} },
  { kind: "SOLDOUT_AD_SPEND", label: "품절 상품 광고비", easy: "품절된 상품에 광고비가 나가고 있어요", params: {} },
  { kind: "MAIN_PRODUCT_AD_OFF", label: "주력 상품 광고 중단", easy: "잘 팔리던 상품 광고가 꺼졌어요", params: {} },
  { kind: "LOW_STOCK", label: "재고 부족", easy: "주요 상품 재고가 얼마 안 남았어요", params: { minStock: 10 } },
  { kind: "BUDGET_EARLY_EXHAUST", label: "예산 조기 소진", easy: "하루 광고 예산이 일찍 바닥나 오후엔 광고가 안 나가요", params: { beforeHour: 18 } },
  { kind: "SYNC_FAILED", label: "데이터 수집 실패", easy: "네이버에서 데이터를 못 가져왔어요. 숫자가 최신이 아닐 수 있어요", params: {} },
  { kind: "DISCOUNT_AFTER_EVENT", label: "행사 끝났는데 할인 유지", easy: "행사가 끝났는데 할인이 아직 걸려 있어요", params: {} },
  { kind: "REFUND_SPIKE", label: "취소 · 환불 급증", easy: "특정 상품 취소 · 환불이 갑자기 늘었어요", params: { pct: 50 } },
];
