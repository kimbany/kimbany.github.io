/**
 * 업로드 보고서 종류와 칸(필드) 정의. 사용자가 올린 파일의 칸 이름을 여기에 연결(매핑)한다.
 * aliases 는 네이버 화면에서 내려받은 파일에 흔히 보이는 칸 이름 — 자동 연결 후보일 뿐이고, 사용자가 바꿀 수 있다.
 */
export interface FieldDef {
  key: string;
  label: string;
  required: boolean;
  type: "date" | "text" | "money" | "int" | "decimal";
  aliases: string[];
}
export interface ReportTypeDef {
  key: "STORE_DAILY" | "SA_CAMPAIGN_DAILY" | "GFA_CAMPAIGN_DAILY";
  label: string;
  easy: string;
  fields: FieldDef[];
}

const date: FieldDef = { key: "date", label: "날짜", required: true, type: "date", aliases: ["날짜", "일자", "일별", "기간", "date", "통계일", "결제일"] };

export const REPORT_TYPES: ReportTypeDef[] = [
  {
    key: "STORE_DAILY",
    label: "스마트스토어 일별 매출",
    easy: "스마트스토어 판매자센터 › 통계에서 내려받은 날짜별 표. 매출은 API 로 이미 들어오니, 방문수(유입수) · 주문수만 있는 파일도 돼요",
    fields: [
      date,
      { key: "grossSales", label: "결제금액(총매출)", required: false, type: "money", aliases: ["결제금액", "총결제금액", "매출", "총매출", "결제 금액"] },
      { key: "refundAmount", label: "환불금액", required: false, type: "money", aliases: ["환불금액", "환불 금액", "취소금액"] },
      { key: "paymentCount", label: "결제건수", required: false, type: "int", aliases: ["결제건수", "결제수", "결제 건수"] },
      { key: "orderCount", label: "주문수", required: false, type: "int", aliases: ["주문수", "주문건수"] },
      { key: "quantity", label: "판매수량", required: false, type: "int", aliases: ["결제상품수량", "판매수량", "수량"] },
      { key: "visits", label: "방문수(유입수)", required: false, type: "int", aliases: ["유입수", "방문수", "방문자수", "세션수"] },
      { key: "sellerDiscount", label: "판매자 할인", required: false, type: "money", aliases: ["판매자할인", "판매자 할인", "상점할인"] },
    ],
  },
  ...(["SA", "GFA"] as const).map(
    (p): ReportTypeDef => ({
      key: p === "SA" ? "SA_CAMPAIGN_DAILY" : "GFA_CAMPAIGN_DAILY",
      label: p === "SA" ? "검색광고 캠페인 일별 보고서" : "GFA 캠페인 일별 보고서",
      easy: p === "SA" ? "검색광고 관리시스템 › 보고서에서 날짜 · 캠페인별로 내려받은 표" : "GFA 관리화면 › 리포트에서 날짜 · 캠페인별로 내려받은 표 (GFA API 는 공식 대행사 승인이 필요해 업로드로 받아요)",
      fields: [
        date,
        { key: "campaign", label: "캠페인", required: true, type: "text", aliases: ["캠페인", "캠페인 이름", "캠페인명", "campaign"] },
        { key: "impressions", label: "노출수", required: false, type: "int", aliases: ["노출수", "노출", "impressions"] },
        { key: "clicks", label: "클릭수", required: false, type: "int", aliases: ["클릭수", "클릭", "clicks"] },
        { key: "spend", label: "광고비(총비용)", required: true, type: "money", aliases: ["총비용", "총비용(vat포함,원)", "광고비", "비용", "소진액", "집행금액"] },
        { key: "conversions", label: "전환수 (구매완료 우선)", required: false, type: "decimal", aliases: ["구매완료 전환수", "구매완료 수", "구매완료수", "구매 전환수", "구매완료전환수", "전환수", "총 전환수"] },
        { key: "conversionRevenue", label: "전환매출 (구매완료 우선)", required: false, type: "money", aliases: ["구매완료 전환 매출액", "구매완료 전환매출액", "구매 전환매출액", "구매완료 전환매출액(원)", "전환매출액", "전환매출", "총 전환매출액(원)"] },
      ],
    }),
  ),
];

export const reportType = (k: string) => REPORT_TYPES.find((r) => r.key === k);
