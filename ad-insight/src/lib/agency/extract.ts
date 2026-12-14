/**
 * 대행사 텍스트에서 "주장"을 뽑는다 (AI 없이도 동작하는 규칙 기반).
 * 대행사 텍스트는 신뢰할 수 없는 데이터다. 안의 문장을 지시로 해석하지 않고, 확인할 대상으로만 다룬다.
 */

export type Channel = "SA" | "GFA" | "ALL";
export type MetricKey =
  | "ROAS"
  | "SALES"
  | "NET_SALES"
  | "AD_REVENUE"
  | "AD_SPEND"
  | "CPC"
  | "CTR"
  | "CVR"
  | "ORDERS"
  | "VISITS"
  | "MER";

export interface NumberToken {
  value: number;
  unit: "%" | "원" | "배" | "건" | "명" | "";
  raw: string;
}

export interface Claim {
  id: string;
  sentence: string;
  channel: Channel;
  metric: MetricKey | null;
  /** "158%에서 222%로" 처럼 이전 → 이후 */
  from?: NumberToken;
  value?: NumberToken;
  /** 상승/하락 표현 */
  direction?: "up" | "down";
  /** "32% 상승" 처럼 변화율 */
  isChangeRate: boolean;
  isDailyAverage: boolean;
  /** 광고비 증액/감액 권장 */
  recommendation?: { action: "increase" | "decrease" | "keep"; pct?: number };
  /** 원인 단정 표현 (덕분에, 효과, 견인 …) */
  causalWords: string[];
  /** 주관적 강조 (대폭, 매우, 압도적 …) */
  hypeWords: string[];
  /** 문장에 나온 상품명 */
  products: string[];
  /** 문장이 '전환' 을 말하면서 '구매' 를 명시했는지 */
  mentionsConversionWithoutPurchase: boolean;
}

const CHANNEL_PATTERNS: [Channel, RegExp][] = [
  ["SA", /(검색\s*광고|SA\b|파워링크|쇼핑\s*검색|키워드\s*광고)/i],
  ["GFA", /(GFA|디스플레이|성과형|ADVoost|부스트업|ADV)/i],
];

const METRIC_PATTERNS: [MetricKey, RegExp][] = [
  ["ROAS", /ROAS|로아스|광고\s*수익률/i],
  ["MER", /MER\b/i],
  ["AD_REVENUE", /(광고\s*)?전환\s*매출|광고\s*매출|광고\s*기여\s*매출/],
  ["AD_SPEND", /광고비|집행\s*금액|소진\s*금액|광고\s*예산/],
  ["CPC", /CPC|클릭당\s*비용|클릭\s*비용/i],
  ["CTR", /CTR|클릭률/i],
  ["CVR", /전환율|CVR/i],
  ["NET_SALES", /순\s*매출|순\s*판매/],
  ["ORDERS", /주문\s*(수|건)|결제\s*건|판매\s*건/],
  ["VISITS", /방문|유입\s*수/],
  ["SALES", /매출|판매\s*금액|판매액/],
];

const CAUSAL = ["덕분", "효과", "견인", "주도", "때문", "기여", "이끌", "힘입어", "영향으로"];
const HYPE = ["대폭", "매우", "크게", "압도적", "최고", "폭발", "급증", "탁월", "우수", "성공적", "역대", "확실", "충분히"];
const UP = /(상승|증가|개선|늘|올랐|오름|성장|확대|향상)/;
const DOWN = /(하락|감소|줄|떨어|악화|축소)/;

/** "48만원" "1,234원" "222%" "2.01배" "18.25건" */
export function parseNumbers(sentence: string): NumberToken[] {
  const out: NumberToken[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(억|천만|백만|만)?\s*(원|%|퍼센트|배|건|명)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(sentence))) {
    const base = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(base)) continue;
    const mult = m[2] === "억" ? 1e8 : m[2] === "천만" ? 1e7 : m[2] === "백만" ? 1e6 : m[2] === "만" ? 1e4 : 1;
    const unitRaw = m[3] ?? (m[2] ? "원" : "");
    const unit = (unitRaw === "퍼센트" ? "%" : unitRaw) as NumberToken["unit"];
    // 날짜 (12월, 2주차, 12/7) 처럼 단위 없는 작은 숫자는 버린다
    if (!unit && !m[2]) continue;
    out.push({ value: base * mult, unit, raw: m[0].trim() });
  }
  return out;
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/(?<=[.!?。])\s+|\n+/)
    .flatMap((s) => {
      // 한 문장에 검색광고와 GFA 가 같이 나오면 "~되었고, ~" 에서 나눠 각각 확인한다
      const both = CHANNEL_PATTERNS.every(([, re]) => re.test(s));
      return both ? s.split(/(?<=고|며),\s*/) : [s];
    })
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && !/^\[샘플/.test(s));
}

export function extractClaims(text: string, knownProducts: string[] = []): Claim[] {
  const sentences = splitSentences(text);
  const claims: Claim[] = [];
  sentences.forEach((sentence, idx) => {
    const channel = CHANNEL_PATTERNS.find(([, re]) => re.test(sentence))?.[0] ?? "ALL";
    const metric = METRIC_PATTERNS.find(([, re]) => re.test(sentence))?.[0] ?? null;
    const nums = parseNumbers(sentence);
    const causalWords = CAUSAL.filter((w) => sentence.includes(w));
    const hypeWords = HYPE.filter((w) => sentence.includes(w));
    const products = knownProducts.filter((p) => sentence.includes(p));
    const direction = UP.test(sentence) ? "up" : DOWN.test(sentence) ? "down" : undefined;

    let recommendation: Claim["recommendation"];
    const rec = sentence.match(/(증액|확대|늘리|감액|축소|줄이|유지)/);
    if (rec && /(권장|제안|추천|하겠|필요|예정|드립니다|하시는)/.test(sentence)) {
      const action = /증액|확대|늘리/.test(rec[1]) ? "increase" : /감액|축소|줄이/.test(rec[1]) ? "decrease" : "keep";
      const p = nums.find((n) => n.unit === "%");
      recommendation = { action, pct: p?.value };
    }

    const fromTo = sentence.match(/(\d[\d,.]*\s*(?:만)?\s*(?:%|원|배))\s*(?:에서|→|->)\s*(\d[\d,.]*\s*(?:만)?\s*(?:%|원|배))/);
    let from: NumberToken | undefined;
    let value: NumberToken | undefined;
    if (fromTo) {
      from = parseNumbers(fromTo[1])[0];
      value = parseNumbers(fromTo[2])[0];
    } else if (!recommendation) {
      value = nums[0];
    }
    const isChangeRate =
      !fromTo && !!value && value.unit === "%" && !!direction && metric !== "ROAS" && metric !== "CTR" && metric !== "CVR";

    const relevant = metric || recommendation || products.length || causalWords.length || hypeWords.length;
    if (!relevant) return;

    claims.push({
      id: `c${idx + 1}`,
      sentence,
      channel,
      metric,
      from,
      value,
      direction,
      isChangeRate,
      isDailyAverage: /일\s*평균|하루\s*평균|일평균/.test(sentence),
      recommendation,
      causalWords,
      hypeWords,
      products,
      mentionsConversionWithoutPurchase: /전환/.test(sentence) && !/구매/.test(sentence),
    });
  });
  return claims;
}
