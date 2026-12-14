/** 브랜드 접근 판정 (순수 함수 — 테스트용) */
export function filterAllowedBrands(orgBrandIds: string[], memberBrandIds: string[]): string[] {
  return memberBrandIds.length ? orgBrandIds.filter((id) => memberBrandIds.includes(id)) : orgBrandIds;
}
