/** 인증정보 종류 → 수집 작업 종류 (없으면 자동 수집 안 함) */
export function jobKindOf(kind: string): "SA_STATS" | "COMMERCE_ORDERS" | "META_STATS" | "CAFE24_ORDERS" | null {
  if (kind === "NAVER_SEARCHAD") return "SA_STATS";
  if (kind === "NAVER_COMMERCE") return "COMMERCE_ORDERS";
  if (kind === "META_ADS") return "META_STATS";
  if (kind === "CAFE24") return "CAFE24_ORDERS";
  return null;
}
