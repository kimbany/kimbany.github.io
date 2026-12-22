/** 브랜드가 하는 광고와 광고비 합계 규칙 (순수 함수 — 저장소를 읽지 않음) */
import { D, type Decimal } from "@/lib/calc/decimal";

interface MetricValue {
  value: Decimal | null;
  source: "daily" | "period" | null;
}
const empty = (): MetricValue => ({ value: null, source: null });
function addMV(a: MetricValue, b: MetricValue): MetricValue {
  if (a.value === null || b.value === null) return empty();
  return { value: a.value.plus(b.value), source: a.source === b.source ? a.source : "period" };
}

export type AdPlatformKey = "NAVER_SA" | "NAVER_GFA" | "META";
export const AD_PLATFORM_LABEL: Record<AdPlatformKey, string> = { NAVER_SA: "검색광고", NAVER_GFA: "GFA", META: "메타 광고" };

/**
 * 브랜드가 하는 광고 (광고비 합계에 꼭 있어야 하는 것).
 * naverAds 가 비어 있으면(null) 예전처럼 검색광고 + GFA, externalAds 에 meta 가 있으면 메타도.
 */
export function expectedPlatforms(b: { naverAds: string | null; externalAds: string | null } | undefined): AdPlatformKey[] {
  const naver = b?.naverAds == null ? ["sa", "gfa"] : b.naverAds.split(",").filter(Boolean);
  const out: AdPlatformKey[] = [];
  if (naver.includes("sa")) out.push("NAVER_SA");
  if (naver.includes("gfa")) out.push("NAVER_GFA");
  if ((b?.externalAds ?? "").split(",").includes("meta")) out.push("META");
  return out;
}

/** 브랜드 하나의 광고 합계: 해야 하는 광고가 하나라도 비면 계산하지 않고, 숫자가 있는 광고는 모두 더한다 */
export function brandAdTotal(values: Record<AdPlatformKey, MetricValue>, expected: AdPlatformKey[]): { value: MetricValue; missing: AdPlatformKey[] } {
  const missing = expected.filter((p) => values[p].value === null);
  const present = (Object.keys(values) as AdPlatformKey[]).filter((p) => values[p].value !== null);
  // 하는 광고가 없다고 설정했고 숫자도 없으면 광고비 0원
  if (!expected.length && !present.length) return { value: { value: D(0), source: "daily" }, missing };
  if (missing.length || !present.length) return { value: empty(), missing };
  return { value: present.map((p) => values[p]).reduce((a, b) => addMV(a, b)), missing };
}
