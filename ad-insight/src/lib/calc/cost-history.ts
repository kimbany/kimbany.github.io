/** 판매일 기준 적용 원가 선택 — 적용 시작일 ≤ 날짜 ≤ 종료일(없으면 계속). 겹치면 가장 늦게 시작한 것. */
export function pickCostAt<T extends { validFrom: string; validTo: string | null }>(history: T[], date: string): T | null {
  const hits = history.filter((h) => h.validFrom <= date && (h.validTo === null || date <= h.validTo));
  return hits.sort((a, b) => b.validFrom.localeCompare(a.validFrom))[0] ?? null;
}
