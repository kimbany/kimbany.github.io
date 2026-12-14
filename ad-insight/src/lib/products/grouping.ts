/**
 * 상품명 → 상품군 자동 분류.
 * "시나노골드 1kg", "[선물용] 시나노골드 2kg 특대과" → 시나노골드.
 * 자동 분류 결과는 사용자가 상품 원가 관리 화면에서 직접 바꿀 수 있다 (Product.groupManual).
 */
export const DEFAULT_PRODUCT_GROUPS: { name: string; keywords: string[] }[] = [
  { name: "블루베리", keywords: ["블루베리"] },
  { name: "시나노골드", keywords: ["시나노골드", "시나노 골드"] },
  { name: "부사사과", keywords: ["부사", "사과"] },
  { name: "레드샤인머스켓", keywords: ["레드샤인머스켓", "레드샤인머스캣", "레드샤인", "레드 샤인"] },
  { name: "샤인머스켓", keywords: ["샤인머스켓", "샤인 머스켓", "샤인머스캣"] },
  { name: "체리", keywords: ["체리"] },
  { name: "감귤", keywords: ["감귤", "귤", "한라봉", "천혜향", "레드향"] },
  { name: "레몬", keywords: ["레몬"] },
  { name: "오렌지", keywords: ["오렌지"] },
  { name: "딸기", keywords: ["딸기"] },
  { name: "복숭아", keywords: ["복숭아"] },
  { name: "골드키위", keywords: ["골드키위", "키위"] },
];

const NOISE = [
  /\[[^\]]*\]/g, // [선물용] [무료배송]
  /\([^)]*\)/g,
  /\d+(\.\d+)?\s*(kg|g|키로|박스|입|과|개|팩|봉)/gi,
  /(특대과|대과|중과|소과|로얄과|가정용|선물용|못난이|무료배송|산지직송|당일발송|프리미엄|고당도)/g,
];

/** 상품명에서 중량 · 옵션 · 홍보 문구를 지운 핵심 이름 */
export function normalizeProductName(name: string): string {
  let s = name;
  for (const re of NOISE) s = s.replace(re, " ");
  return s.replace(/\s+/g, " ").trim();
}

/**
 * 상품군 찾기. 더 긴(구체적인) 키워드가 먼저 이긴다 — "레드샤인머스켓" 이 "샤인머스켓" 보다 우선.
 */
export function classifyProduct(
  name: string,
  groups: { name: string; keywords: string[] }[] = DEFAULT_PRODUCT_GROUPS,
): string | null {
  const target = name.replace(/\s+/g, "");
  let best: { group: string; len: number } | null = null;
  for (const g of groups) {
    for (const k of g.keywords) {
      const kk = k.replace(/\s+/g, "");
      if (target.includes(kk) && (!best || kk.length > best.len)) best = { group: g.name, len: kk.length };
    }
  }
  return best?.group ?? null;
}
