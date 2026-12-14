/** 캠페인 · 키워드 · 검색어 평가 — 쉬운 말 판정 + 권장 조치 (추천만, 광고 설정을 바꾸지 않음) */
export type Advice = { grade: "손해" | "주의" | "이익 구간" | "판단 보류"; easy: string; action: string };

export function adviseCampaign(p: { spend: number; roas: number; breakEvenRoas: number | null; minSpend?: number }): Advice {
  const min = p.minSpend ?? 30000;
  if (p.spend < min) return { grade: "판단 보류", easy: "아직 쓴 광고비가 적어서 좋고 나쁨을 말하기 일러요.", action: "추가 데이터 필요" };
  if (p.roas === 0) return { grade: "손해", easy: "광고비를 썼는데 광고로는 한 건도 안 팔렸어요.", action: "중단 또는 키워드 · 상품 점검 검토" };
  if (p.roas < 100) return { grade: "손해", easy: "쓴 광고비보다 광고로 팔린 금액이 적어요.", action: "광고비 감액 · 제외 검색어 등록 검토" };
  if (p.breakEvenRoas !== null && p.roas < p.breakEvenRoas)
    return { grade: "주의", easy: "광고비보다는 많이 팔지만, 원가까지 빼면 손해일 수 있어요.", action: "입찰가 인하 검토" };
  if (p.breakEvenRoas === null) return { grade: "판단 보류", easy: "원가가 없어 이익이 남는지 아직 몰라요.", action: "원가 등록 후 재평가" };
  return { grade: "이익 구간", easy: "원가를 빼도 이익이 남는 수준이에요.", action: "유지 · 증액 검토 (효율 하락 여부 함께 확인)" };
}
