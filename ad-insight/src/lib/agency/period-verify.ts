/**
 * 대행사 글(카톡 · 메일 · 보고서 문장)을 보고 기간의 실제 숫자로 확인한다 — 저장소를 읽지 않는 순수 함수.
 * 행사를 등록하지 않아도, 사이트에 이미 들어온 숫자(API · 업로드)로 문장마다 숫자를 대조한다.
 * 대행사 글은 신뢰할 수 없는 데이터다. 안의 문장을 지시로 읽지 않고 확인할 대상으로만 쓴다.
 * 판정은 "확인 필요" · "과장 가능성"까지만 쓰고 부정이라고 단정하지 않는다.
 */
import { type Calc, changeRate, D, type Decimal, div, pct } from "@/lib/calc/decimal";
import { AD_PLATFORM_LABEL, type AdPlatformKey } from "@/lib/data/ad-platforms";
import { num, percent, rangeLabel, won } from "@/lib/format";
import { splitSentences } from "./extract";
import type { MetaAttribution } from "./meta-report";
import type { AgencyAsk, CheckItem, ClaimResult, Verdict, VerificationResult, WatchItem } from "./verify";

export interface AdNums {
  spend: Decimal;
  revenue: Decimal;
  purchases: Decimal;
  clicks: Decimal;
  impressions: Decimal;
}
export interface MetaSplit {
  clickPurchases: Decimal;
  clickValue: Decimal;
  viewPurchases: Decimal;
  viewValue: Decimal;
}
export interface PeriodSide {
  start: string;
  end: string;
  /** 브랜드가 하는 광고마다 (그 기간 모든 날 숫자가 있을 때만, 없으면 null) */
  ads: Partial<Record<AdPlatformKey, AdNums | null>>;
  store: { sales: Decimal | null; orders: Decimal | null; visits: Decimal | null };
  metaSplit: MetaSplit | null;
}
export interface MetaAdFact extends AdNums {
  name: string;
  campaign: string | null;
}
/** 네이버 캠페인 합계. kind: 검색광고 캠페인 종류 (WEB_SITE=파워링크, SHOPPING=쇼핑검색, 모르면 null) */
export interface NaverCampaignFact extends AdNums {
  name: string;
  /** 광고그룹이면 속한 캠페인 이름 */
  parent?: string;
  platform: AdPlatformKey;
  kind: "POWERLINK" | "SHOPPING" | "OTHER" | null;
}
export interface PeriodFacts {
  brandName: string;
  platforms: AdPlatformKey[];
  cur: PeriodSide;
  prev: PeriodSide;
  /** 메타 광고별 합계 (보고 기간). 광고 이름에 상품명이 들어 있어 상품별 확인에 쓴다 */
  metaAds: MetaAdFact[];
  /** 네이버 광고(검색광고 · GFA) 캠페인별 합계 (보고 기간). 캠페인 이름으로 상품을 찾는다 */
  naverCampaigns?: NaverCampaignFact[];
  /** 비교 기간의 네이버 캠페인별 합계 (파워링크 · 쇼핑검색 변화 확인용) */
  naverCampaignsPrev?: NaverCampaignFact[];
  /** 검색광고 광고그룹별 합계 (쇼핑검색은 보통 광고그룹이 상품) */
  naverAdgroups?: NaverCampaignFact[];
  naverAdgroupsPrev?: NaverCampaignFact[];
  /** 광고그룹 숫자가 있는 날 수 (기간의 모든 날에 있어야 상품 합계에 씀) */
  adgroupDays?: { cur: number; prev: number };
  /** 스마트스토어 상품별 실제 매출 (보고 기간, 커머스 API 주문) */
  productSales?: { name: string; sales: Decimal; orders: Decimal }[];
  rangeFrom: "form" | "text" | "default";
}

// ───────────────────────── 기간 찾기 ─────────────────────────

const pad = (n: number) => String(n).padStart(2, "0");
function ymd(y: number, m: number, d: number) {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  // "11.31" 처럼 없는 날은 그 달 마지막 날로
  d = Math.min(d, new Date(Date.UTC(y, m, 0)).getUTCDate());
  return `${y}-${pad(m)}-${pad(d)}`;
}
/** 글에 적힌 기간 ("12/14~12/20", "12월 14일 ~ 20일", "2026-12-14 ~ 2026-12-20"). 없으면 null */
export function detectRange(text: string, today: string): { start: string; end: string } | null {
  const ty = Number(today.slice(0, 4));
  const tm = Number(today.slice(5, 7));
  const yearOf = (m: number) => (m > tm ? ty - 1 : ty);
  const S = String.raw`\s*(?:~|∼|〜|-|–|—|부터)\s*`;
  const tries: [RegExp, (m: RegExpMatchArray) => [string | null, string | null]][] = [
    [new RegExp(String.raw`(\d{4})[-./](\d{1,2})[-./](\d{1,2})${S}(?:(\d{4})[-./])?(\d{1,2})[-./](\d{1,2})`), (m) => [ymd(+m[1], +m[2], +m[3]), ymd(+(m[4] ?? m[1]), +m[5], +m[6])]],
    [new RegExp(String.raw`(\d{1,2})월\s*(\d{1,2})일?${S}(?:(\d{1,2})월\s*)?(\d{1,2})일`), (m) => [ymd(yearOf(+m[1]), +m[1], +m[2]), ymd(yearOf(+(m[3] ?? m[1])), +(m[3] ?? m[1]), +m[4])]],
    [new RegExp(String.raw`(?<![\d.])(\d{1,2})[/.](\d{1,2})(?:\([^)]*\))?${S}(\d{1,2})[/.](\d{1,2})`), (m) => [ymd(yearOf(+m[1]), +m[1], +m[2]), ymd(yearOf(+m[3]), +m[3], +m[4])]],
  ];
  for (const [re, f] of tries) {
    const m = text.match(re);
    if (!m) continue;
    const [s, e] = f(m);
    if (s && e && s <= e && e <= today) return { start: s, end: e };
  }
  return null;
}

// ───────────────────────── 문장 읽기 ─────────────────────────

type Metric = "SPEND" | "AD_REVENUE" | "SALES" | "ROAS" | "PURCHASES" | "ORDERS" | "VISITS" | "CPC" | "CTR" | "CVR" | "CPA" | "CLICKS" | "IMPRESSIONS" | "MONEY";
const METRIC_NAME: Record<Metric, string> = {
  SPEND: "광고비",
  AD_REVENUE: "광고 매출(메타 · 네이버가 센 전환 매출)",
  SALES: "실제 매출",
  ROAS: "ROAS",
  PURCHASES: "구매(광고가 센 전환)",
  ORDERS: "실제 주문",
  VISITS: "방문",
  CPC: "클릭당 비용",
  CTR: "클릭률",
  CVR: "구매율",
  CPA: "구매 1건당 광고비",
  CLICKS: "클릭",
  IMPRESSIONS: "노출",
  MONEY: "금액",
};
const LABELS: [Metric, RegExp][] = [
  ["ROAS", /ROAS|로아스|광고\s*수익률/i],
  ["CPA", /CPA|구매\s*당|건당|구매\s*단가/i],
  ["CPC", /CPC|클릭\s*당|클릭\s*비용/i],
  ["CTR", /CTR|클릭률/i],
  ["CVR", /CVR|전환율|구매율|구매\s*전환율/i],
  ["SPEND", /광고비|지출|집행|소진|예산|사용\s*금액/],
  ["AD_REVENUE", /광고\s*매출|전환\s*매출|전환\s*값|전환\s*금액|구매\s*금액|구매\s*전환값|기여\s*매출/],
  ["SALES", /자사몰\s*매출|전체\s*매출|총\s*매출|실\s*매출|스토어\s*매출|매출/],
  ["ORDERS", /주문/],
  ["PURCHASES", /구매|전환/],
  ["VISITS", /방문|유입|도착/],
  ["CLICKS", /클릭/],
  ["IMPRESSIONS", /노출/],
];
const CHANGE_AFTER = /^\s*(?:p|%p)?\s*(?:정도\s*)?(상승|증가|늘|올랐|개선|성장|향상|하락|감소|줄|떨어|악화)/;
const CAUSAL = ["덕분", "효과로", "효과가", "견인", "주도", "힘입어", "영향으로", "때문에"];
const HYPE = ["대폭", "매우", "압도적", "최고", "폭발", "급증", "탁월", "역대", "확실", "성공적"];

interface Num {
  value: number;
  unit: "%" | "원" | "배" | "건" | "명" | "회" | "";
  index: number;
  raw: string;
}
function numbersIn(s: string): Num[] {
  const out: Num[] = [];
  const re = /(\d[\d,]*(?:\.\d+)?)\s*(억|천만|백만|만|천)?\s*(원|%|퍼센트|배|건|명|회)?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(s))) {
    const base = Number(m[1].replace(/,/g, ""));
    if (!Number.isFinite(base)) continue;
    const mult = { 억: 1e8, 천만: 1e7, 백만: 1e6, 만: 1e4, 천: 1e3 }[m[2] as "억"] ?? 1;
    const unit = (m[3] === "퍼센트" ? "%" : (m[3] ?? (m[2] ? "원" : ""))) as Num["unit"];
    if (!unit) continue; // 날짜 · 주차처럼 단위 없는 숫자는 버린다
    // 날짜 (12/14 의 14 다음 ~) 나 "W51" 같은 건 단위가 없어 이미 빠짐
    out.push({ value: base * mult, unit, index: m.index, raw: m[0].trim() });
  }
  return out;
}

interface Said {
  metric: Metric;
  value: number;
  raw: string;
  /** "32% 상승" 처럼 전 기간 대비 변화 */
  change?: "up" | "down";
}

function readNumbers(sentence: string, channel: Channel, hasProduct: boolean, hint: Metric | null = null): Said[] {
  const nums = numbersIn(sentence);
  const out: Said[] = [];
  let prevEnd = 0;
  for (const n of nums) {
    const before = sentence.slice(Math.max(prevEnd, n.index - 18), n.index);
    const after = sentence.slice(n.index + n.raw.length, n.index + n.raw.length + 8);
    prevEnd = n.index + n.raw.length;
    const ch = after.match(CHANGE_AFTER);
    const change = ch ? (/상승|증가|늘|올랐|개선|성장|향상/.test(ch[1]) ? "up" : "down") : undefined;
    // 가장 가까운 이름표
    let label: Metric | null = null;
    let at = -1;
    for (const [k, re] of LABELS) {
      const all = [...before.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`))];
      const last = all.at(-1);
      if (last && last.index! > at) {
        at = last.index!;
        label = k;
      }
    }
    if (label === "SALES" && (channel !== "ALL" || hasProduct) && !/자사몰|전체|총|실\s*매출|스토어/.test(before)) label = "AD_REVENUE";
    let metric: Metric | null = label;
    if (n.unit === "배") metric = "ROAS";
    // 이름표가 없으면 바로 위 소제목("○세부 지출", "○ROAS")을 따른다
    if (!metric && hint) {
      const hintMoney = ["SPEND", "AD_REVENUE", "SALES", "CPC", "CPA"].includes(hint);
      const hintRate = ["ROAS", "CTR", "CVR"].includes(hint);
      if ((hintMoney && n.unit === "원") || (hintRate && n.unit === "%") || (!hintMoney && !hintRate && ["건", "명", "회"].includes(n.unit))) metric = hint;
    }
    if (!metric) {
      // 이름표 없는 "50건"(예: 리뷰 30~50건)은 무엇의 건수인지 몰라 건너뛴다
      if (n.unit === "원") metric = "MONEY";
      else continue;
    }
    // 단위가 이름표와 안 맞으면 버린다 (예: "광고비 32% 상승"은 변화율로만)
    const money = ["SPEND", "AD_REVENUE", "SALES", "CPC", "CPA", "MONEY"].includes(metric);
    const rate = ["ROAS", "CTR", "CVR"].includes(metric);
    if (!change) {
      if (money && n.unit !== "원") continue;
      if (rate && n.unit !== "%" && n.unit !== "배") continue;
      if (!money && !rate && n.unit !== "건" && n.unit !== "명" && n.unit !== "회") continue;
    } else if (n.unit !== "%") continue;
    out.push({ metric, value: n.unit === "배" ? n.value * 100 : n.value, raw: n.raw, change });
  }
  return out;
}

type Channel = "META" | "SA" | "POWERLINK" | "SHOPPING" | "GFA" | "ALL";
const CHANNEL_RE: [Exclude<Channel, "ALL">, RegExp][] = [
  ["META", /메타|페이스북|인스타|meta|facebook|\bFB\b/i],
  ["POWERLINK", /파워\s*링크/],
  ["SHOPPING", /쇼핑\s*검색/],
  ["GFA", /GFA|디스플레이|성과형|애드\s*부스트|ADVoost/i],
  ["SA", /검색\s*광고|\bSA\b/i],
];
function channelsIn(s: string): Exclude<Channel, "ALL">[] {
  return CHANNEL_RE.filter(([, re]) => re.test(s)).map(([c]) => c);
}
function channelOf(s: string): Channel {
  const list = channelsIn(s);
  return list.length === 1 ? list[0] : list.includes("POWERLINK") && list.length === 2 && list.includes("SA") ? "POWERLINK" : list.includes("SHOPPING") && list.length === 2 && list.includes("SA") ? "SHOPPING" : list.length ? "ALL" : "ALL";
}
const CHANNEL_NAME: Record<Channel, string> = { META: "메타 광고", SA: "검색광고", POWERLINK: "파워링크", SHOPPING: "쇼핑검색", GFA: "GFA", ALL: "" };

/**
 * 소제목 줄인지: "1) 파워링크", "2) 쇼핑검색", "4) GFA" → 그 아래 줄은 그 광고 이야기.
 * "○세부 지출", "○ROAS" 처럼 숫자 없는 이름표 줄 → 아래 줄의 이름 없는 숫자가 그 지표.
 * 번호 붙은 다른 제목("2. 세팅상 개선되어야 할 점") → 범위를 전체로 되돌림.
 */
function headingOf(line: string): { section?: Channel; hint?: Metric | null } | null {
  if (line.length > 40 || numbersIn(line).length) return null;
  const marker = /^\s*(\d+\s*[).]|[①-⑩]|[가-하]\s*[).]|■|▶|►|#+|\[)/.test(line);
  const chans = channelsIn(line);
  const bare = line.replace(/^\s*(\d+\s*[).]|[①-⑩]|[가-하]\s*[).]|■|▶|►|#+|[○●◆◇□\-·•*])\s*/, "");
  if (chans.length) {
    const rest = CHANNEL_RE.reduce((t, [, re]) => t.replace(new RegExp(re.source, `${re.flags.replace("g", "")}g`), ""), bare).replace(/[\s/,·&+()[\]-]/g, "");
    if (marker || rest.length <= 4) return { section: chans.length === 1 ? chans[0] : "ALL", hint: null };
    return null;
  }
  if (marker) return { section: "ALL", hint: null };
  if (bare.length <= 15) {
    const m = LABELS.find(([, re]) => re.test(bare));
    if (m) return { hint: m[0] };
  }
  return null;
}

/** 광고 이름에서 상품명 후보 (예: "[전환] 261120_시나노골드_02" → 시나노골드) */
export function productTokens(adNames: string[]): string[] {
  const STOP = /^(전환|트래픽|판매|광고|자사몰|전체상품|전체|소재|신규|테스트|선물용|리타겟|리타게팅|도달|인지|영상|이미지|카드|캐러셀)$/;
  const set = new Set<string>();
  for (const n of adNames)
    for (const t of n.split(/[_\-\s[\]()/·,]+/)) if (/^[가-힣A-Za-z]{2,12}$/.test(t) && /[가-힣]/.test(t) && !STOP.test(t)) set.add(t);
  return [...set].sort((a, b) => b.length - a.length);
}
function productsIn(sentence: string, tokens: string[]): string[] {
  const out = new Set<string>();
  for (const t of tokens) if (sentence.includes(t)) out.add(t);
  // "감홍사과 : 약 64만원" 처럼 문장 맨 앞 "이름 :" 도 상품으로 본다
  const lead = sentence.replace(/^[\s\-·•*▶►■□○●◆◇\d.)]+/, "").match(/^([가-힣A-Za-z][가-힣A-Za-z\s]{0,14}?)\s*[:：]/);
  if (lead && /[가-힣]/.test(lead[1]) && !LABELS.some(([, re]) => re.test(lead[1]))) out.add(lead[1].trim());
  // 긴 이름에 포함되는 짧은 이름은 뺀다 (샤인머스켓 / 레드샤인머스켓)
  const list = [...out];
  return list.filter((p) => !list.some((q) => q !== p && q.includes(p) && sentence.includes(q)));
}

// ───────────────────────── 실제 숫자 ─────────────────────────

const ZERO: AdNums = { spend: D(0), revenue: D(0), purchases: D(0), clicks: D(0), impressions: D(0) };
const addAd = (a: AdNums, b: AdNums): AdNums => ({
  spend: a.spend.plus(b.spend),
  revenue: a.revenue.plus(b.revenue),
  purchases: a.purchases.plus(b.purchases),
  clicks: a.clicks.plus(b.clicks),
  impressions: a.impressions.plus(b.impressions),
});

interface Scope {
  label: string;
  ads: AdNums | null;
  why?: string;
  /** 상품별일 때 묶은 광고 이름 */
  adNames?: string[];
  meta: boolean;
  /** 상품별일 때 그 상품의 실제 매출 (스마트스토어) */
  productSales?: { sales: Decimal; orders: Decimal; names: string[] };
  /** 결과에 같이 적을 안내 (예: 종류를 몰라 뺀 캠페인) */
  note?: string;
}
function scopeFor(f: PeriodFacts, side: PeriodSide, channel: Channel, product: string | null): Scope {
  if (product) {
    const key = product.replace(/\s/g, "");
    const has = (name: string) => name.replace(/\s/g, "").includes(key);
    const runsMeta = f.platforms.includes("META") && (channel === "ALL" || channel === "META");
    const naverOk = (c: { platform: AdPlatformKey; kind: NaverCampaignFact["kind"] }) =>
      f.platforms.includes(c.platform) &&
      (channel === "ALL" ||
        (channel === "SA" && c.platform === "NAVER_SA") ||
        (channel === "GFA" && c.platform === "NAVER_GFA") ||
        (channel === "POWERLINK" && c.platform === "NAVER_SA" && c.kind === "POWERLINK") ||
        (channel === "SHOPPING" && c.platform === "NAVER_SA" && c.kind === "SHOPPING"));
    const metaHit = runsMeta ? f.metaAds.filter((a) => has(a.name)) : [];
    const naverList = side === f.cur ? (f.naverCampaigns ?? []) : (f.naverCampaignsPrev ?? []);
    const periodDays = Math.round((Date.parse(side.end) - Date.parse(side.start)) / 86_400_000) + 1;
    const groupDays = (side === f.cur ? f.adgroupDays?.cur : f.adgroupDays?.prev) ?? periodDays;
    const groupsAll = side === f.cur ? (f.naverAdgroups ?? []) : (f.naverAdgroupsPrev ?? []);
    // 빠진 날이 있으면 상품 광고비가 실제보다 적게 나오므로 쓰지 않는다
    const groupPartial = groupsAll.length > 0 && groupDays < periodDays;
    const groupList = groupPartial ? [] : groupsAll;
    // 광고그룹 이름에서 먼저 찾고, 광고그룹이 안 걸린 캠페인만 캠페인 이름으로 (겹쳐 세지 않게)
    const groupHit = groupList.filter((g) => naverOk(g) && has(g.name));
    const naverHit = [...groupHit, ...naverList.filter((c) => naverOk(c) && has(c.name) && !groupHit.some((g) => g.parent === c.name))];
    const salesHit = (f.productSales ?? []).filter((p) => has(p.name));
    const hits = [...metaHit, ...naverHit];
    const productSales = salesHit.length
      ? { sales: salesHit.reduce((a, b) => a.plus(b.sales), D(0)), orders: salesHit.reduce((a, b) => a.plus(b.orders), D(0)), names: salesHit.map((p) => p.name) }
      : undefined;
    const parts = [
      ...(metaHit.length ? [`메타 광고 ${metaHit.length}개`] : []),
      ...(groupHit.length ? [`네이버 광고그룹 ${groupHit.length}개`] : []),
      ...(naverHit.length > groupHit.length ? [`네이버 캠페인 ${naverHit.length - groupHit.length}개`] : []),
      ...(productSales ? [`스마트스토어 상품 ${salesHit.length}개`] : []),
    ];
    if (!hits.length && !productSales) {
      const why: string[] = [];
      if (runsMeta) why.push(f.metaAds.length ? `메타 광고 이름에 '${product}'가 없어요` : "메타 광고별 숫자가 아직 없어요 (다음 자동 수집 뒤 다시 검증해 주세요)");
      const saList = naverList.filter((c) => c.platform === "NAVER_SA");
      const kindUnknown = (channel === "POWERLINK" || channel === "SHOPPING") && saList.length > 0 && saList.every((c) => c.kind === null);
      if (groupPartial && groupsAll.some((g) => naverOk(g) && has(g.name)))
        why.push(`광고그룹 '${product}' 숫자가 이 기간 ${periodDays}일 중 ${groupDays}일만 있어 합계를 내지 않았어요 (지난 기간은 자동 수집으로 채우는 중이에요)`);
      else if (kindUnknown) why.push("검색광고 캠페인 종류(파워링크 · 쇼핑검색) 정보가 아직 없어요. 다음 자동 수집(매시 7분) 뒤 다시 검증해 주세요");
      else if (channel !== "META" && f.platforms.some((p) => p !== "META"))
        why.push(
          naverList.length
            ? `네이버 ${channel === "ALL" ? "광고" : CHANNEL_NAME[channel]} 캠페인 · 광고그룹 이름에 '${product}'가 없어요${groupList.length ? "" : " (광고그룹별 숫자는 다음 자동 수집 뒤부터 있어요)"}`
            : "네이버 광고 캠페인 숫자가 이 기간에 없어요",
        );
      why.push((f.productSales ?? []).length ? `스마트스토어 상품 이름에도 '${product}'가 없어요` : "상품별 매출(스마트스토어 주문)이 이 기간에 없어요");
      return { label: `'${product}'`, ads: null, why: `${why.join(" · ")}. 대행사가 쓴 이름과 광고 · 상품 이름이 다를 수 있어요.`, meta: runsMeta };
    }
    return {
      label: `이름에 '${product}'가 들어간 ${parts.join(" · ")}`,
      ads: hits.length ? hits.reduce<AdNums>((a, b) => addAd(a, b), ZERO) : null,
      why: hits.length ? undefined : `'${product}'라는 이름의 광고(캠페인)는 없어요. 상품 매출만 확인했어요.`,
      adNames: [...hits.map((h) => ("parent" in h && h.parent ? `${h.parent} › ${h.name}` : h.name)), ...salesHit.map((p) => p.name)],
      meta: metaHit.length > 0 && !naverHit.length,
      productSales,
    };
  }
  const pick = (k: AdPlatformKey): Scope => {
    const v = side.ads[k];
    return { label: AD_PLATFORM_LABEL[k], ads: v ?? null, why: v ? undefined : `${AD_PLATFORM_LABEL[k]} 숫자가 이 기간에 다 있지 않아요.`, meta: k === "META" };
  };
  if (channel === "POWERLINK" || channel === "SHOPPING") {
    const name = CHANNEL_NAME[channel];
    if (!f.platforms.includes("NAVER_SA")) return { label: name, ads: null, why: "브랜드 설정에 검색광고가 없어요.", meta: false };
    const list = (side === f.cur ? f.naverCampaigns : f.naverCampaignsPrev) ?? [];
    const sa = list.filter((c) => c.platform === "NAVER_SA");
    if (!sa.length) return { label: name, ads: null, why: "검색광고 캠페인 숫자가 이 기간에 없어요.", meta: false };
    const unknown = sa.filter((c) => c.kind === null);
    if (unknown.length === sa.length) return { label: name, ads: null, why: "검색광고 캠페인 종류(파워링크 · 쇼핑검색) 정보가 아직 없어요. 다음 자동 수집(매시 7분) 뒤 다시 검증해 주세요.", meta: false };
    const hit = sa.filter((c) => c.kind === channel);
    const unknownSpend = unknown.reduce((a, c) => a.plus(c.spend), D(0));
    return {
      label: `검색광고 중 ${name} 캠페인 ${hit.length}개`,
      ads: hit.reduce<AdNums>((a, b) => addAd(a, b), ZERO),
      adNames: hit.map((h) => h.name),
      meta: false,
      note: unknown.length
        ? `종류(파워링크 · 쇼핑검색)를 알 수 없는 검색광고 캠페인 ${unknown.length}개(광고비 ${won(unknownSpend)})는 빼고 셌어요: ${unknown.slice(0, 4).map((c) => c.name).join(", ")}${unknown.length > 4 ? " 외" : ""}. 지운 캠페인이거나 엑셀로 올린 숫자일 수 있어요.`
        : undefined,
    };
  }
  if (channel === "META") return pick("META");
  if (channel === "SA") return pick("NAVER_SA");
  if (channel === "GFA") return pick("NAVER_GFA");
  if (f.platforms.length === 1) return pick(f.platforms[0]);
  if (!f.platforms.length) return { label: "광고", ads: null, why: "브랜드 설정에 하는 광고가 없어요.", meta: false };
  const parts = f.platforms.map((k) => side.ads[k]);
  if (parts.some((p) => !p)) return { label: "광고 합계", ads: null, why: "브랜드가 하는 광고 중 이 기간 숫자가 빠진 것이 있어요.", meta: false };
  return { label: `광고 합계 (${f.platforms.map((k) => AD_PLATFORM_LABEL[k]).join(" + ")})`, ads: parts.reduce<AdNums>((a, b) => addAd(a, b!), ZERO), meta: false };
}

function actualOf(metric: Metric, s: Scope, side: PeriodSide): Calc | null {
  const a = s.ads;
  const store = (v: Decimal | null) => (v === null ? null : ({ ok: true, value: v } as Calc));
  switch (metric) {
    case "SALES":
      return s.productSales ? store(s.productSales.sales) : store(side.store.sales);
    case "ORDERS":
      return s.productSales ? store(s.productSales.orders) : store(side.store.orders);
    case "VISITS":
      return store(side.store.visits);
  }
  if (!a) return null;
  switch (metric) {
    case "SPEND":
      return { ok: true, value: a.spend };
    case "AD_REVENUE":
      return { ok: true, value: a.revenue };
    case "PURCHASES":
      return { ok: true, value: a.purchases };
    case "CLICKS":
      return { ok: true, value: a.clicks };
    case "IMPRESSIONS":
      return { ok: true, value: a.impressions };
    case "ROAS":
      return pct(a.revenue, a.spend);
    case "CPC":
      return div(a.spend, a.clicks);
    case "CTR":
      return pct(a.clicks, a.impressions);
    case "CVR":
      return pct(a.purchases, a.clicks);
    case "CPA":
      return div(a.spend, a.purchases);
    default:
      return null;
  }
}
const fmt = (metric: Metric, v: Decimal) =>
  ["SPEND", "AD_REVENUE", "SALES", "CPC", "CPA", "MONEY"].includes(metric) ? won(v) : ["ROAS", "CTR", "CVR"].includes(metric) ? percent(v, metric === "ROAS" ? 0 : 2) : num(v);

const RANK: Record<Verdict, number> = { CALC_ERROR: 5, EXAGGERATED: 4, BASIS_DIFF: 3, NEEDS_CHECK: 2, INSUFFICIENT_EXPLANATION: 2, MATCH: 1, WELL_SUPPORTED: 1, UNVERIFIABLE: 0 };

function judge(said: Said, actual: Decimal, rough: boolean, isRate: boolean): Verdict {
  const diff = Math.abs(said.value - actual.toNumber());
  const base = Math.abs(actual.toNumber());
  if (isRate) {
    if (diff <= Math.max(1, base * 0.03)) return "MATCH";
    return diff <= Math.max(5, base * 0.15) ? "BASIS_DIFF" : "CALC_ERROR";
  }
  if (diff <= Math.max(rough ? base * 0.06 : base * 0.03, 1)) return "MATCH";
  return diff <= base * 0.15 ? "BASIS_DIFF" : "CALC_ERROR";
}

// ───────────────────────── 검증 ─────────────────────────

export function verifyPeriodText(text: string, f: PeriodFacts): VerificationResult & { attribution: MetaAttribution | null } {
  const claims: ClaimResult[] = [];
  const checks: CheckItem[] = [];
  const mustWatch: WatchItem[] = [];
  const asks: AgencyAsk[] = [];
  const omitted: string[] = [];
  const curLabel = rangeLabel(f.cur.start, f.cur.end);
  const prevLabel = rangeLabel(f.prev.start, f.prev.end);
  const tokens = productTokens([...(f.platforms.includes("META") ? f.metaAds.map((a) => a.name) : []), ...(f.naverCampaigns ?? []).map((c) => c.name), ...(f.naverAdgroups ?? []).map((c) => c.name)]);
  const causalSentences: string[] = [];

  // 줄마다 소제목(파워링크 · 쇼핑검색 …)과 이름표(○세부 지출 · ○ROAS)를 기억해 아래 줄에 적용
  const units: { sentence: string; section: Channel; hint: Metric | null }[] = [];
  let section: Channel = "ALL";
  let hint: Metric | null = null;
  for (const raw of text.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const h = headingOf(line);
    if (h) {
      if (h.section !== undefined) section = h.section;
      if (h.hint !== undefined) hint = h.hint;
      continue;
    }
    for (const sentence of splitSentences(line)) units.push({ sentence, section, hint });
  }

  units.forEach(({ sentence, section, hint }, idx) => {
    if (sentence.length > 400) return;
    const own = channelOf(sentence);
    const channel = own !== "ALL" ? own : section;
    const products = productsIn(sentence, tokens);
    const nums = readNumbers(sentence, channel, products.length > 0, hint);
    const causal = CAUSAL.filter((w) => sentence.includes(w));
    if (causal.length) causalSentences.push(sentence);
    if (!nums.length) return;
    const product = products[0] ?? null;
    const scope = scopeFor(f, f.cur, channel, product);
    const prevScope = scopeFor(f, f.prev, channel, product);
    const rough = /약|대략|정도|가량|만원|천원|억/.test(sentence);
    const actual: string[] = [];
    const verdicts: Verdict[] = [];
    const notes: string[] = [];
    if (scope.note) notes.push(scope.note);
    for (const s of nums) {
      const isRate = ["ROAS", "CTR", "CVR"].includes(s.metric);
      if (s.change) {
        const c = actualOf(s.metric, scope, f.cur);
        const p = actualOf(s.metric, prevScope, f.prev);
        if (!c?.ok || !p?.ok) {
          verdicts.push("UNVERIFIABLE");
          actual.push(`${METRIC_NAME[s.metric]} 변화: ${prevLabel} 또는 ${curLabel} 숫자가 없어 확인하지 못했어요.`);
          continue;
        }
        const r = isRate ? { ok: true as const, value: c.value.minus(p.value) } : changeRate(c.value, p.value);
        if (!r.ok) {
          verdicts.push("UNVERIFIABLE");
          actual.push(`${METRIC_NAME[s.metric]} 변화: 지난 기간이 0이라 계산 불가`);
          continue;
        }
        const real = r.value.toNumber();
        const said = s.change === "down" ? -s.value : s.value;
        const wrongWay = Math.sign(real) !== Math.sign(said) && Math.abs(real) >= 1;
        const v: Verdict = wrongWay ? "CALC_ERROR" : Math.abs(real - said) <= Math.max(2, Math.abs(real) * 0.1) ? "MATCH" : Math.abs(real - said) <= Math.max(5, Math.abs(real) * 0.3) ? "BASIS_DIFF" : "CALC_ERROR";
        verdicts.push(v);
        actual.push(
          `${METRIC_NAME[s.metric]} 변화: ${fmt(s.metric, p.value)} → ${fmt(s.metric, c.value)} (${isRate ? `${real > 0 ? "+" : ""}${num(real, 1)}%p` : percent(real, 1, true)}) · 대행사 ${s.change === "up" ? "+" : "-"}${num(s.value, 1)}%`,
        );
        if (wrongWay) notes.push(`${METRIC_NAME[s.metric]}는 실제로 ${real > 0 ? "늘었어요" : "줄었어요"}. 방향이 반대예요.`);
        continue;
      }
      if (s.metric === "MONEY") {
        // 무엇의 금액인지 안 적힌 경우: 광고비 · 광고 매출 · (상품이면) 실제 상품 매출 중 가까운 쪽
        const cands: [string, Decimal][] = [];
        const sp = actualOf("SPEND", scope, f.cur);
        const rv = actualOf("AD_REVENUE", scope, f.cur);
        if (sp?.ok) cands.push(["광고비", sp.value]);
        if (rv?.ok) cands.push(["광고 매출", rv.value]);
        if (scope.productSales) cands.push(["실제 상품 매출(스마트스토어)", scope.productSales.sales]);
        if (!cands.length) {
          verdicts.push("UNVERIFIABLE");
          actual.push(`${s.raw}: ${scope.why ?? "비교할 숫자가 없어요."}`);
          continue;
        }
        const best = cands.reduce((a, b) => (Math.abs(b[1].toNumber() - s.value) < Math.abs(a[1].toNumber() - s.value) ? b : a));
        const v = judge(s, best[1], rough, false);
        verdicts.push(v);
        actual.push(`${s.raw} (무엇의 금액인지 안 적혀 있어요): ${cands.map(([n, x]) => `${n} ${won(x)}`).join(" · ")} → ${best[0]}와 ${v === "MATCH" ? "같아요" : "가장 가깝지만 차이가 있어요"}`);
        if (v !== "MATCH") notes.push("금액이 광고비인지 매출인지 적어 달라고 하면 확인이 쉬워요.");
        continue;
      }
      const a = actualOf(s.metric, scope, f.cur);
      if (!a) {
        verdicts.push("UNVERIFIABLE");
        actual.push(`${METRIC_NAME[s.metric]}: ${["SALES", "ORDERS", "VISITS"].includes(s.metric) ? "스토어(자사몰) 숫자가 이 기간에 다 있지 않아요." : (scope.why ?? "비교할 숫자가 없어요.")}`);
        continue;
      }
      if (!a.ok) {
        verdicts.push("UNVERIFIABLE");
        actual.push(`${METRIC_NAME[s.metric]}: 계산 불가 (0으로 나눔)`);
        continue;
      }
      const v = judge(s, a.value, rough, isRate);
      verdicts.push(v);
      actual.push(`${METRIC_NAME[s.metric]}: 실제 ${fmt(s.metric, a.value)} · 대행사 ${s.raw}`);
      if (s.metric === "ROAS" && scope.meta && !product && f.cur.metaSplit && scope.ads) {
        const click = pct(f.cur.metaSplit.clickValue, scope.ads.spend);
        if (click.ok) actual.push(`  ↳ 클릭해서 산 것만 치면 ROAS ${percent(click.value, 0)}`);
      }
      if (["SALES", "ORDERS"].includes(s.metric) && channel !== "ALL") notes.push("자사몰 실제 숫자는 광고로 온 손님만이 아니라 모든 손님의 합계예요.");
    }
    const worst = verdicts.reduce<Verdict>((w, x) => (RANK[x] > RANK[w] ? x : w), "UNVERIFIABLE");
    const hype = HYPE.filter((w) => sentence.includes(w));
    const verdict: Verdict = worst === "MATCH" && hype.length && verdicts.length ? "MATCH" : worst;
    const easy =
      verdict === "MATCH"
        ? `숫자가 사이트에 들어온 실제 숫자와 같아요.${hype.length ? ` 다만 '${hype.join("', '")}' 같은 표현은 숫자가 말해 주지 않는 해석이에요.` : ""}`
        : verdict === "BASIS_DIFF"
          ? "숫자가 조금 달라요. 기간 · 포함한 캠페인 · 숫자를 뽑은 시점(메타는 28일 동안 숫자가 조금씩 바뀜)이 달라서일 수 있어요."
          : verdict === "CALC_ERROR"
            ? "숫자가 실제와 많이 달라요. 어떤 기간 · 어떤 캠페인 기준인지 대행사에 확인해 보세요."
            : "비교할 숫자가 사이트에 아직 없어 확인하지 못했어요.";
    claims.push({
      claimId: `p${idx + 1}`,
      sentence,
      verdict,
      agencySays: sentence,
      actual: [...actual, ...notes],
      easy,
      checked: `${curLabel} · ${scope.label}${nums.some((n) => n.change) ? ` (변화는 ${prevLabel}와 비교)` : ""}${["SALES", "ORDERS", "VISITS"].some((m) => nums.some((n) => n.metric === m)) ? " · 자사몰 실제 숫자(카페24 · 스마트스토어)" : ""}${scope.adNames ? ` — ${scope.adNames.slice(0, 6).join(", ")}${scope.adNames.length > 6 ? " 외" : ""}` : ""}`,
      criterion: "금액 · 건수는 3% 안(‘약’ · ‘만원’처럼 반올림한 말은 6% 안)이면 '데이터 일치', 15% 안이면 '집계 기준 차이', 더 다르면 '계산 오류'. ROAS · 비율은 1%p(또는 3%) 안이면 일치, 5%p(또는 15%) 안이면 기준 차이. 변화율은 방향이 반대면 '계산 오류'.",
    });
  });

  // ── 큰 그림 ──
  const meta = f.cur.ads.META ?? null;
  if (f.platforms.includes("META") && meta && f.cur.store.orders) {
    const share = div(meta.purchases, f.cur.store.orders);
    checks.push({
      key: "meta-vs-orders",
      label: "메타가 센 구매 vs 자사몰 실제 결제 주문",
      verdict: share.ok && share.value.gt(1) ? "EXAGGERATED" : share.ok && share.value.gte(0.7) ? "NEEDS_CHECK" : "WELL_SUPPORTED",
      easy:
        share.ok && share.value.gte(0.7)
          ? "메타가 '광고 덕분'이라고 센 구매가 자사몰 전체 결제 주문과 비슷하거나 더 많아요. 다른 경로로 산 손님까지 메타 덕분으로 셌을 수 있어요."
          : "메타가 센 구매가 자사몰 전체 주문 중 일부라 무리 없는 수준이에요.",
      evidence: [`${curLabel}: 메타 구매 ${num(meta.purchases)}건 / 자사몰 결제 주문 ${num(f.cur.store.orders)}건 (${share.ok ? percent(share.value.times(100), 0) : "계산 불가"})`],
      criterion: "100% 초과면 '과장 가능성', 70% 이상이면 '추가 확인 필요'.",
    });
  }
  let attribution: MetaAttribution | null = null;
  if (meta && f.cur.metaSplit) {
    const s = f.cur.metaSplit;
    const row = { label: curLabel, spend: meta.spend.toString(), clickPurchases: s.clickPurchases.toString(), clickValue: s.clickValue.toString(), viewPurchases: s.viewPurchases.toString(), viewValue: s.viewValue.toString() };
    attribution = { weeks: [row], total: row };
    const share = div(s.viewPurchases, s.clickPurchases.plus(s.viewPurchases));
    if (share.ok && share.value.gte(0.3))
      checks.push({
        key: "click-vs-view",
        label: "클릭해서 산 것 vs 보기만 하고 산 것",
        verdict: "NEEDS_CHECK",
        easy: `메타 구매 중 ${percent(share.value.times(100), 0)}가 광고를 누르지 않고 보기만 한 사람의 구매예요. 광고 효과는 '클릭해서 산 것' 기준으로 보는 게 안전해요.`,
        evidence: [`클릭 ${num(s.clickPurchases)}건 · ${won(s.clickValue)} / 보기만 ${num(s.viewPurchases)}건 · ${won(s.viewValue)}`],
        criterion: "보기만 하고 산 구매가 30% 이상이면 '추가 확인 필요'.",
      });
  }
  // 광고비가 늘 때 자사몰 매출도 늘었나
  const scopeNow = scopeFor(f, f.cur, "ALL", null);
  const scopePrev = scopeFor(f, f.prev, "ALL", null);
  if (scopeNow.ads && scopePrev.ads && f.cur.store.sales && f.prev.store.sales) {
    const ad = changeRate(scopeNow.ads.spend, scopePrev.ads.spend);
    const sales = changeRate(f.cur.store.sales, f.prev.store.sales);
    if (ad.ok && sales.ok) {
      const adUp = ad.value.toNumber();
      const sUp = sales.value.toNumber();
      checks.push({
        key: "spend-vs-sales",
        label: `광고비 변화 vs 자사몰 매출 변화 (${prevLabel} → ${curLabel})`,
        verdict: adUp > 10 && sUp < adUp / 2 ? "NEEDS_CHECK" : "WELL_SUPPORTED",
        easy:
          adUp > 10 && sUp < adUp / 2
            ? "광고비를 늘린 만큼 자사몰 실제 매출이 늘지 않았어요. 늘린 광고비가 실제 매출로 이어졌는지 확인이 필요해요."
            : "광고비 변화와 실제 매출 변화가 크게 어긋나지 않아요.",
        evidence: [
          `${scopeNow.label}: ${won(scopePrev.ads.spend)} → ${won(scopeNow.ads.spend)} (${percent(ad.value, 1, true)})`,
          `자사몰 실제 매출: ${won(f.prev.store.sales)} → ${won(f.cur.store.sales)} (${percent(sales.value, 1, true)})`,
        ],
        criterion: "광고비가 10% 넘게 늘었는데 실제 매출 증가가 그 절반도 안 되면 '추가 확인 필요'.",
      });
    }
  }
  if (meta) {
    const r = pct(meta.revenue, meta.spend);
    if (r.ok && r.value.lt(100))
      mustWatch.push({
        title: `메타 자체 계산으로도 광고비가 광고 매출보다 많아요 (ROAS ${percent(r.value, 0)})`,
        easy: `${curLabel} 메타 광고비 ${won(meta.spend)}, 메타가 센 광고 매출 ${won(meta.revenue)}. 원가 · 배송비까지 빼면 손해가 더 커요.`,
        evidence: [`메타 API (같은 광고 계정 전체 캠페인)`],
        impactWon: meta.spend.minus(meta.revenue).toNumber(),
        impactLabel: `메타 기준 부족분 ${won(meta.spend.minus(meta.revenue))}`,
      });
  }
  if (causalSentences.length)
    checks.push({
      key: "causal",
      label: "원인을 단정한 문장",
      verdict: "INSUFFICIENT_EXPLANATION",
      easy: "'덕분', '효과로' 처럼 광고 때문이라고 단정한 문장이 있어요. 숫자가 같이 움직였다고 광고 때문이라고 할 수는 없어요. 같은 기간 다른 일(행사 · 할인 · 계절 · 인스타 게시물)이 있었는지 함께 보세요.",
      evidence: causalSentences.slice(0, 5),
      criterion: "원인을 단정하는 말이 있으면 근거를 더 달라고 하는 게 좋아요.",
    });

  const unver = claims.filter((c) => c.verdict === "UNVERIFIABLE").length;
  const bad = claims.filter((c) => c.verdict === "CALC_ERROR").length;
  const diff = claims.filter((c) => c.verdict === "BASIS_DIFF").length;
  if (bad) asks.push({ kind: "question", text: `보고하신 숫자는 어떤 기간 · 어떤 캠페인 기준인가요? (${curLabel} 기준 실제 숫자와 차이가 커요)`, why: `${bad}개 문장의 숫자가 실제와 15% 넘게 달라요.` });
  if (claims.some((c) => c.actual.some((a) => a.includes("무엇의 금액인지")))) asks.push({ kind: "request", text: "금액마다 광고비인지, 광고 매출인지 같이 적어 주세요.", why: "금액만 적혀 있어 무엇인지 알 수 없는 문장이 있어요." });
  if (claims.some((c) => c.actual.some((a) => a.includes("광고 이름에")))) asks.push({ kind: "request", text: "상품별 숫자에 해당 광고(또는 광고 세트) 이름을 같이 적어 주세요.", why: "상품 이름으로 광고를 찾지 못한 문장이 있어요." });
  if (meta && f.cur.metaSplit) asks.push({ kind: "question", text: "메타 구매는 어떤 기여 기준으로 셌나요? (클릭 후 7일 · 조회 후 1일 포함 여부)", why: "보기만 하고 산 구매까지 들어가면 성과가 커 보여요." });

  if (!claims.length) omitted.push("글에서 확인할 숫자(광고비 · ROAS · 구매 · 매출 등)를 찾지 못했어요. 숫자가 들어 있는 문장을 붙여넣어 주세요.");
  if (f.rangeFrom === "default") omitted.push(`글에 기간이 없어 ${curLabel}(지난주)로 확인했어요. 다른 기간이면 '기간'을 열어 직접 넣어 주세요.`);

  const headline = !claims.length
    ? "확인할 숫자를 찾지 못했어요."
    : bad
      ? `${claims.length}개 문장 중 ${bad}개의 숫자가 실제와 많이 달라요. 기준을 확인해 보세요.`
      : unver === claims.length
        ? "비교할 숫자가 사이트에 아직 없어 확인하지 못했어요."
        : diff
          ? "대부분 실제 숫자와 비슷하지만, 일부는 집계 기준 차이가 있어요."
          : "대행사가 말한 숫자는 실제 숫자와 같아요. 해석이 맞는지는 아래 점검표를 보세요.";
  const summaryEasy = [
    `${curLabel} 기준으로 확인했어요${f.rangeFrom === "text" ? " (글에 적힌 기간)" : f.rangeFrom === "form" ? " (직접 넣은 기간)" : " (지난주)"}. 변화는 ${prevLabel}와 비교했어요.`,
    claims.length ? `문장 ${claims.length}개: 일치 ${claims.filter((c) => c.verdict === "MATCH").length} · 기준 차이 ${diff} · 많이 다름 ${bad} · 확인 불가 ${unver}` : "",
    ...(meta && f.cur.metaSplit
      ? [(() => {
          const c = pct(f.cur.metaSplit.clickValue, meta.spend);
          const a = pct(meta.revenue, meta.spend);
          return `메타: 광고비 ${won(meta.spend)} · ROAS ${a.ok ? percent(a.value, 0) : "계산 불가"} (클릭해서 산 것만 치면 ${c.ok ? percent(c.value, 0) : "계산 불가"})`;
        })()]
      : []),
    ...checks.filter((c) => c.verdict === "NEEDS_CHECK" || c.verdict === "EXAGGERATED").slice(0, 2).map((c) => `${c.label}: ${c.easy.split(".")[0]}.`),
  ].filter(Boolean);
  const basis = [
    `보고 기간 ${curLabel}, 비교 기간 ${prevLabel}`,
    ...f.platforms.map((k) => `${AD_PLATFORM_LABEL[k]}: ${f.cur.ads[k] ? "사이트에 들어온 숫자(API · 업로드)" : "이 기간 숫자 없음"}`),
    "스토어 · 자사몰: 결제 완료 주문 · 결제금액 · 방문 (카페24 · 스마트스토어)",
    ...(f.platforms.includes("META") && f.metaAds.length ? [`메타 광고별 숫자 ${f.metaAds.length}개 (상품별 확인은 광고 이름에 상품명이 들어 있는지로 묶음)`] : []),
    ...((f.naverCampaigns ?? []).length ? [`네이버 광고 캠페인 ${f.naverCampaigns!.length}개 (상품별 확인은 캠페인 이름으로 묶음)`] : []),
    ...((f.productSales ?? []).length ? [`스마트스토어 상품 ${f.productSales!.length}개의 실제 매출 (주문 기준)`] : []),
  ];
  return { attribution, headline, summaryEasy, claims, checks, mustWatch, omittedNegatives: omitted, asks, basis, provider: "rules" };
}
