/**
 * 대행사 보고서 검증 엔진 (규칙 기반 — AI 키가 없어도 동작).
 *
 * 하는 일
 *  1. 대행사 문장의 숫자가 실제 데이터와 맞는지 (일치 / 계산 오류 / 집계 기준 차이 / 검증 불가)
 *  2. 숫자는 맞는데 해석이 앞서간 곳 (과장 가능성) — 근거를 같이 보여 준다
 *  3. 보고서에 없지만 사장님이 꼭 봐야 할 것 (빠진 나쁜 소식)
 *  4. 대행사에 확인할 질문 · 요청할 일
 *
 * 원칙: 대행사의 고의 · 허위를 단정하지 않는다. "확인이 필요해요" 로 말한다.
 * 모든 수치는 calc 엔진 결과만 쓴다.
 */
import { D, type Calc } from "../calc/decimal";
import {
  type CampaignPerf,
  type EventComparison,
  campaignsBelowRoas,
  dailyAverageGrowth,
  preEventTrend,
} from "../calc/event";
import { breakEvenRoas } from "../calc/metrics";
import { percent, rangeLabel, times, won } from "../format";
import { type Claim, extractClaims, splitSentences } from "./extract";

export type Verdict =
  | "MATCH"
  | "CALC_ERROR"
  | "BASIS_DIFF"
  | "INSUFFICIENT_EXPLANATION"
  | "NEEDS_CHECK"
  | "WELL_SUPPORTED"
  | "UNVERIFIABLE"
  | "EXAGGERATED";

export const VERDICT_INFO: Record<Verdict, { label: string; easy: string; tone: "good" | "bad" | "warn" | "neutral" }> = {
  MATCH: { label: "데이터 일치", easy: "대행사가 말한 숫자가 실제 데이터와 같아요.", tone: "good" },
  WELL_SUPPORTED: { label: "근거 충분", easy: "말한 내용을 데이터가 뒷받침해요.", tone: "good" },
  CALC_ERROR: { label: "계산 오류", easy: "숫자가 실제 데이터와 달라요.", tone: "bad" },
  EXAGGERATED: { label: "과장 가능성", easy: "숫자는 맞아도, 그 숫자로 하기엔 너무 좋게 해석했어요.", tone: "bad" },
  BASIS_DIFF: { label: "집계 기준 차이", easy: "세는 기준이 달라서 숫자가 다를 수 있어요.", tone: "warn" },
  INSUFFICIENT_EXPLANATION: { label: "설명 부족", easy: "결론만 있고 왜 그런지 근거가 부족해요.", tone: "warn" },
  NEEDS_CHECK: { label: "추가 확인 필요", easy: "지금 데이터만으로는 맞다 틀리다 하기 어려워요. 확인이 필요해요.", tone: "warn" },
  UNVERIFIABLE: { label: "검증 불가", easy: "비교할 데이터가 아직 없어요.", tone: "neutral" },
};

export interface ProductFact {
  name: string;
  preTotal: number;
  preDays: number;
  postTotal: number;
  postDays: number;
}

export interface VerificationFacts {
  brandName: string;
  comparison: EventComparison | null;
  campaigns: CampaignPerf[];
  campaignPeriod?: { start: string; end: string };
  /** 행사의 원래 종료일 (진행 중이면 비교 기간보다 뒤) */
  eventEnd?: string;
  products: ProductFact[];
  dailySales: { date: string; value: number }[];
  /** 행사 직전 기간보다 앞선 평소 기간 (행사 전부터 매출이 오르고 있었는지 확인용) */
  baseline?: { start: string; end: string };
  changes: { date: string; description: string }[];
  /** 실제 등록된 광고비 차감 전 공헌이익률(소수). 원가 미등록이면 null */
  marginRate: number | null;
  /** 원가 미등록일 때 예시로 쓸 공헌이익률 */
  exampleMarginRate: number;
  /** 원가가 일부라도 등록되어 있는지 */
  costRegistered?: boolean;
  hasInventoryData: boolean;
  hasOffCampaignData: boolean;
  isDemo: boolean;
}

export interface ClaimResult {
  claimId: string;
  sentence: string;
  verdict: Verdict;
  /** 대행사가 한 말 요약 */
  agencySays: string;
  /** 실제 데이터 */
  actual: string[];
  /** 쉬운 설명 — 광고를 몰라도 이해할 수 있게 */
  easy: string;
  /** 무엇을 (어떤 데이터 · 기간) 확인했는지 */
  checked: string;
  /** 어떤 기준으로 판정했는지 */
  criterion: string;
}

export interface CheckItem {
  key: string;
  label: string;
  verdict: Verdict;
  easy: string;
  evidence: string[];
  /** 어떤 기준으로 판정했는지 */
  criterion: string;
}

export interface WatchItem {
  title: string;
  easy: string;
  evidence: string[];
  /** 대략적인 돈의 크기 (정렬용, 원) */
  impactWon: number;
  impactLabel?: string;
}

export interface AgencyAsk {
  kind: "question" | "request";
  text: string;
  why: string;
}

export interface VerificationResult {
  headline: string;
  summaryEasy: string[];
  claims: ClaimResult[];
  checks: CheckItem[];
  mustWatch: WatchItem[];
  omittedNegatives: string[];
  asks: AgencyAsk[];
  basis: string[];
  provider: "rules";
}

// ───────────────────────── 도우미 ─────────────────────────

const close = (a: number, b: number, relTol = 0.03, absTol = 0) => Math.abs(a - b) <= Math.max(absTol, Math.abs(b) * relTol);
const pctClose = (a: number, b: number) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.03);
const v = (c: Calc): number | null => (c.ok ? c.value.toNumber() : null);

function breakEven(f: VerificationFacts) {
  const rate = f.marginRate ?? f.exampleMarginRate;
  const be = breakEvenRoas(rate);
  return { rate, known: f.marginRate !== null, value: v(be) };
}

function preTrend(f: VerificationFacts) {
  const c = f.comparison;
  if (!c || !f.baseline) return null;
  const t = preEventTrend(f.dailySales, f.baseline, { start: c.pre.start, end: c.pre.end });
  if (!t.growth.ok || !t.baselineAvg.ok || !t.preAvg.ok) return null;
  return { growth: t.growth.value.toNumber(), baselineAvg: t.baselineAvg.value.toNumber(), preAvg: t.preAvg.value.toNumber() };
}

function productFacts(f: VerificationFacts, name: string) {
  const p = f.products.find((x) => x.name === name);
  const growth = p ? v(dailyAverageGrowth(p.preTotal, p.preDays, p.postTotal, p.postDays)) : null;
  const campaign = f.campaigns.find((c) => name.includes(c.name) || c.name.includes(name));
  return { p, growth, campaign };
}

// ───────────────────────── 주장별 검증 ─────────────────────────

function checkClaimInner(c: Claim, f: VerificationFacts): Omit<ClaimResult, "checked" | "criterion"> {
  const base = { claimId: c.id, sentence: c.sentence };
  const cmp = f.comparison;
  const be = breakEven(f);
  const trend = preTrend(f);

  // 1) 광고비 증액 · 감액 권장
  if (c.recommendation && cmp) {
    const below = campaignsBelowRoas(f.campaigns, 100);
    const ratio = v(cmp.postAds.adCostRatio);
    const actual: string[] = [
      `지금도 순매출의 ${percent(ratio)}를 광고비로 쓰고 있어요 (일평균 순매출 ${won(cmp.post.netSales)} 중 광고비 ${won(cmp.postAds.totalSpend)}).`,
    ];
    if (below.campaigns.length)
      actual.push(
        `광고비만큼도 못 팔고 있는 캠페인(ROAS 100% 미만)이 ${below.campaigns.length}개, 광고비 합계 ${won(below.spendSum)} — ${below.campaigns.map((x) => `${x.name} ${percent(x.roas, 0)}`).join(", ")}.`,
      );
    if (!be.known) actual.push(`상품 원가가 등록돼 있지 않아 광고비를 늘렸을 때 이익이 남는지 아직 계산할 수 없어요.`);
    if (c.recommendation.action === "increase") {
      const add = c.recommendation.pct ? cmp.postAds.totalSpend.times(c.recommendation.pct).div(100) : null;
      if (add) actual.push(`${c.recommendation.pct}% 늘리면 하루 약 ${won(add)}, 한 달(30일) 약 ${won(add.times(30))}을 더 쓰게 돼요.`);
      return {
        ...base,
        verdict: "INSUFFICIENT_EXPLANATION",
        agencySays: `광고비를 ${c.recommendation.pct ? `${c.recommendation.pct}% ` : ""}늘리자고 해요.`,
        actual,
        easy:
          "광고비를 늘리기 전에, 지금 돈만 쓰고 덜 팔리는 광고부터 정리하는 게 순서예요. 손해 나는 광고까지 같이 커지면 손해도 같이 커져요. 어떤 캠페인에, 왜, 얼마를 늘리는지 대행사에게 구체적으로 받아야 해요.",
      };
    }
    return {
      ...base,
      verdict: "NEEDS_CHECK",
      agencySays: c.recommendation.action === "decrease" ? "광고비를 줄이자고 해요." : "지금처럼 유지하자고 해요.",
      actual,
      easy: "어떤 캠페인을 기준으로 판단했는지 확인해 보세요.",
    };
  }

  // 2) 상품 반응 (시나노골드 · 체리 …)
  if (c.products.length && !c.metric) {
    const actual: string[] = [];
    let anyBad = false;
    let anyGood = false;
    for (const name of c.products) {
      const { p, growth, campaign } = productFacts(f, name);
      if (p) {
        if (growth !== null) {
          actual.push(`${name}: 하루 평균 판매 ${won(p.preTotal / p.preDays)} → ${won(p.postTotal / p.postDays)} (${percent(growth, 1, true)})`);
          if (growth >= 20) anyGood = true;
        } else {
          actual.push(`${name}: 행사 전 판매 0원 → 행사 후 ${p.postDays}일간 ${won(p.postTotal)} (전에는 안 팔려서 증가율은 계산할 수 없어요)`);
        }
      }
      if (campaign) {
        const r = Number(campaign.roas);
        actual.push(`${name} 검색광고 캠페인: 광고비 ${won(campaign.spend)}, ROAS ${percent(r, 0)}${r < 100 ? " — 쓴 광고비보다 광고로 팔린 금액이 적어요" : ""}`);
        if (r < 100) anyBad = true;
      }
    }
    if (actual.length === 0)
      return { ...base, verdict: "UNVERIFIABLE", agencySays: "상품 반응이 좋다고 해요.", actual: ["해당 상품의 판매 · 광고 데이터가 아직 없어요."], easy: VERDICT_INFO.UNVERIFIABLE.easy };
    return {
      ...base,
      verdict: anyBad ? "EXAGGERATED" : anyGood ? "WELL_SUPPORTED" : "NEEDS_CHECK",
      agencySays: `${c.products.join(" · ")} 반응이 좋다고 해요.`,
      actual,
      easy: anyBad
        ? "상품 판매가 늘어난 것과 그 상품 광고가 돈값을 하는지는 별개예요. 판매가 조금 늘어도 광고비가 더 많이 나가면 손해예요. 상품별로 나눠서 봐야 해요."
        : "판매가 실제로 늘었어요. 다만 이게 광고 때문인지, 행사 · 시즌 때문인지는 따로 확인이 필요해요.",
    };
  }

  if (!cmp) {
    return { ...base, verdict: "UNVERIFIABLE", agencySays: c.sentence, actual: ["비교할 기간 데이터가 없어요."], easy: VERDICT_INFO.UNVERIFIABLE.easy };
  }

  // 3) 매출 증가율
  if ((c.metric === "SALES" || c.metric === "NET_SALES") && c.isChangeRate && c.value) {
    const said = c.value.value;
    const gross = v(cmp.grossSalesChange);
    const net = v(cmp.netSalesChange);
    const actual = [
      `총매출(하루 평균): ${won(cmp.pre.grossSales)} → ${won(cmp.post.grossSales)} (${percent(gross, 1, true)})`,
      `순매출(취소 · 환불 · 할인 반영, 하루 평균): ${won(cmp.pre.netSales)} → ${won(cmp.post.netSales)} (${percent(net, 1, true)})`,
    ];
    let verdict: Verdict = "UNVERIFIABLE";
    let easy = "";
    if (gross !== null && pctClose(said, gross)) {
      verdict = net !== null && !pctClose(said, net) ? "BASIS_DIFF" : "MATCH";
      easy = `말한 ${percent(said, 0)}는 '총매출' 기준이에요. 실제로 손에 남는 쪽에 가까운 '순매출'은 ${percent(net, 1)}만 늘었어요.`;
    } else if (net !== null && pctClose(said, net)) {
      verdict = "MATCH";
      easy = "순매출 기준 숫자와 같아요.";
    } else {
      verdict = "CALC_ERROR";
      easy = `실제 데이터로 계산하면 총매출 ${percent(gross, 1, true)}, 순매출 ${percent(net, 1, true)}예요. 어떤 기간 · 기준으로 계산했는지 물어봐야 해요.`;
    }
    if (c.causalWords.length || c.hypeWords.length) {
      if (trend && trend.growth > 20) {
        actual.push(
          `행사 전 평소(${rangeLabel(f.baseline!.start, f.baseline!.end)}) 하루 평균 ${won(trend.baselineAvg)} → 행사 직전 3일 ${won(trend.preAvg)} (${percent(trend.growth, 0, true)}) — 행사 시작 전에 이미 매출이 크게 올라 있었어요.`,
        );
        const changesBefore = f.changes.filter((x) => x.date < cmp.post.start && x.date >= (f.baseline?.start ?? ""));
        if (changesBefore.length) actual.push(`행사 전에 있었던 변화: ${changesBefore.map((x) => `${x.date.slice(5)} ${x.description}`).join(", ")}`);
        verdict = "EXAGGERATED";
        easy +=
          " 그런데 행사 시작 전부터 이미 매출이 오르고 있었어요(주력상품 추가, 연말 시즌 등). 그래서 늘어난 매출을 전부 '행사 효과'라고 보기는 어려워요.";
      }
      actual.push(
        `늘어난 매출(하루 ${won(cmp.grossSalesIncrease)})을 위해 더 쓴 돈: 판매자 부담 할인 +${won(cmp.sellerDiscountIncrease)}, 광고비 +${won(cmp.adSpendIncrease)} (합계 하루 ${won(cmp.extraCostIncrease)})`,
      );
    }
    return { ...base, verdict, agencySays: `매출이 ${percent(said, 0)} 늘었다고 해요${c.causalWords.length ? " (행사 · 광고 덕분이라고 설명)" : ""}.`, actual, easy: easy.trim() };
  }

  // 4) ROAS
  if (c.metric === "ROAS" && c.value) {
    const ch = c.channel === "GFA" ? "GFA" : "SA";
    const preR = v(ch === "SA" ? cmp.preAds.saRoas : cmp.preAds.gfaRoas);
    const postR = v(ch === "SA" ? cmp.postAds.saRoas : cmp.postAds.gfaRoas);
    const chName = ch === "SA" ? "검색광고" : "GFA(디스플레이 광고)";
    const actual = [`${chName} ROAS: 행사 전 ${percent(preR, 0)} → 행사 후 ${percent(postR, 0)} (광고비 1만원당 광고로 팔린 금액 ${won((postR ?? 0) * 100)})`];
    const okNow = postR !== null && pctClose(c.value.value, postR);
    const okFrom = !c.from || (preR !== null && pctClose(c.from.value, preR));
    let verdict: Verdict = okNow && okFrom ? "MATCH" : "CALC_ERROR";
    let easy = okNow && okFrom ? "숫자는 실제와 같아요." : `실제 계산 값은 ${percent(postR, 0)}예요. 계산 기준을 확인해야 해요.`;
    if (be.value !== null) {
      actual.push(
        be.known
          ? `우리 상품의 손익분기 ROAS: ${percent(be.value, 0)} (이보다 낮으면 광고로 팔수록 손해)`
          : `원가가 아직 등록되지 않았어요. 예를 들어 광고비 빼기 전 이익률이 ${percent(be.rate * 100, 0)}라면 손익분기 ROAS는 ${percent(be.value, 0)}예요.`,
      );
      if (postR !== null && postR < be.value) {
        easy += ` ROAS가 좋아진 건 맞지만, 원가까지 생각하면 아직 '손해 구간'일 수 있어요. ROAS ${percent(postR, 0)}는 광고비 1만원으로 ${won(postR * 100)}어치 팔았다는 뜻이고, 이익률 ${percent(be.rate * 100, 0)}면 남는 돈은 ${won(postR * 100 * be.rate)} — 광고비 1만원보다 적어요.`;
        if (c.hypeWords.length && verdict === "MATCH") verdict = be.known ? "EXAGGERATED" : "NEEDS_CHECK";
      }
    }
    if (ch === "SA" && cmp.pre.sa?.ctr !== undefined && cmp.post.sa?.ctr !== undefined) {
      const drop = v(dailyAverageGrowth(Number(cmp.pre.sa.ctr), 1, Number(cmp.post.sa.ctr), 1));
      if (drop !== null && drop < -30)
        actual.push(`같은 기간 검색광고 클릭률(CTR)은 ${percent(cmp.pre.sa.ctr, 2)} → ${percent(cmp.post.sa.ctr, 2)}로 ${percent(Math.abs(drop), 0)} 떨어졌어요 — 광고를 보고 누르는 사람 비율이 절반 이하로 줄었어요.`);
    }
    if (ch === "GFA")
      actual.push("GFA 전환매출은 광고를 '보기만 하고' 나중에 산 경우까지 포함될 수 있어서 검색광고 ROAS와 같은 잣대로 비교하기 어려워요.");
    return { ...base, verdict, agencySays: `${chName} ROAS가 ${c.from ? `${c.from.raw}에서 ` : ""}${c.value.raw}${c.hypeWords.length ? `로 '${c.hypeWords.join(", ")}' 좋다` : ""}고 해요.`, actual, easy: easy.trim() };
  }

  // 5) 광고 전환매출 금액
  if (c.metric === "AD_REVENUE" && c.value && c.value.unit === "원") {
    const sum = cmp.postAds.conversionRevenueSimpleSum.toNumber();
    const gross = Number(cmp.post.grossSales);
    const matchesSum = close(c.value.value, sum, 0.03, 10000);
    const actual = [
      `검색광고 전환매출 ${won(cmp.post.sa?.conversionRevenue)} + GFA 전환매출 ${won(cmp.post.gfa?.conversionRevenue)} = 단순 합계 ${won(sum)} (하루 평균)`,
      `실제 가게 총매출(하루 평균)은 ${won(gross)} — 광고 쪽 합계가 실제 매출보다 ${won(sum - gross)} 더 커요.`,
    ];
    if (matchesSum && sum > gross) {
      return {
        ...base,
        verdict: "EXAGGERATED",
        agencySays: `광고로 하루 ${c.value.raw} 팔렸다${c.causalWords.length ? "며 광고가 매출 대부분을 이끌었다" : ""}고 해요.`,
        actual,
        easy:
          "검색광고와 GFA는 같은 주문을 각자 '내 덕분'이라고 셀 수 있어요. 그래서 두 숫자를 더하면 실제 매출보다 커지는 일이 생겨요. 실제로 광고 때문에 더 팔린 금액은 이보다 작아요. '광고가 매출 대부분을 만들었다'고 말할 근거로는 부족해요.",
      };
    }
    return {
      ...base,
      verdict: matchesSum ? "NEEDS_CHECK" : "CALC_ERROR",
      agencySays: `광고 전환매출이 ${c.value.raw}라고 해요.`,
      actual,
      easy: matchesSum ? "두 광고의 전환매출을 단순히 더한 값이에요. 중복이 있을 수 있어요." : "실제 데이터와 금액이 달라요. 어떤 기간 · 기준인지 확인이 필요해요.",
    };
  }

  // 6) 광고비 금액
  if (c.metric === "AD_SPEND" && c.value && c.value.unit === "원") {
    const target =
      c.channel === "SA" ? Number(cmp.post.sa?.spend) : c.channel === "GFA" ? Number(cmp.post.gfa?.spend) : cmp.postAds.totalSpend.toNumber();
    const ok = close(c.value.value, target);
    return {
      ...base,
      verdict: ok ? "MATCH" : "CALC_ERROR",
      agencySays: `광고비가 ${c.value.raw}라고 해요.`,
      actual: [`실제 하루 평균 광고비: ${won(target)}`],
      easy: ok ? "광고비 숫자가 실제와 같아요." : "광고비가 실제와 달라요. 꺼진(OFF) 캠페인 비용이 빠졌는지, 기간이 다른지 확인하세요.",
    };
  }

  // 7) CPC · CTR · 전환율
  if ((c.metric === "CPC" || c.metric === "CTR" || c.metric === "CVR") && c.value && c.channel !== "ALL") {
    const s = c.channel === "SA" ? cmp.post.sa : cmp.post.gfa;
    const key = c.metric === "CPC" ? "cpc" : c.metric === "CTR" ? "ctr" : "cvr";
    const actualV = s?.[key];
    if (actualV === undefined)
      return { ...base, verdict: "UNVERIFIABLE", agencySays: c.sentence, actual: ["비교할 데이터가 없어요."], easy: VERDICT_INFO.UNVERIFIABLE.easy };
    const ok = close(c.value.value, Number(actualV), 0.05, 0.05);
    return {
      ...base,
      verdict: ok ? "MATCH" : "CALC_ERROR",
      agencySays: c.sentence,
      actual: [`실제 값: ${key === "cpc" ? won(actualV) : percent(actualV, 2)}`],
      easy: ok ? "숫자가 실제와 같아요." : "숫자가 실제와 달라요.",
    };
  }

  // 8) 그 밖에 원인 · 강조 표현만 있는 문장
  if (c.causalWords.length || c.hypeWords.length) {
    return {
      ...base,
      verdict: "NEEDS_CHECK",
      agencySays: c.sentence,
      actual: [],
      easy: `'${[...c.causalWords, ...c.hypeWords].join("', '")}' 같은 표현은 해석이에요. 무엇을 근거로 그렇게 판단했는지 숫자로 받아 보세요.`,
    };
  }

  return { ...base, verdict: "UNVERIFIABLE", agencySays: c.sentence, actual: [], easy: VERDICT_INFO.UNVERIFIABLE.easy };
}


// ───────────────────────── 무엇을 · 어떤 기준으로 확인했는지 (판정 순서는 checkClaimInner 와 같다) ─────────────────────────

function claimBasis(c: Claim, f: VerificationFacts): { checked: string; criterion: string } {
  const cmp = f.comparison;
  const periods = cmp ? `행사 전 ${rangeLabel(cmp.pre.start, cmp.pre.end)}(${cmp.pre.days}일) vs 행사 후 ${rangeLabel(cmp.post.start, cmp.post.end)}(${cmp.post.days}일), 하루 평균` : "";
  const beText = f.marginRate !== null ? "등록한 원가로 계산한 손익분기 ROAS" : `원가 미등록이라 예시 이익률 ${percent(f.exampleMarginRate * 100, 0)}로 계산한 손익분기 ROAS`;
  if (c.recommendation && cmp)
    return {
      checked: `${periods}의 순매출 · 광고비, 캠페인별 광고비 · ROAS${f.campaignPeriod ? ` (${rangeLabel(f.campaignPeriod.start, f.campaignPeriod.end)})` : ""}`,
      criterion: "늘리자는 권장은 ① ROAS 100% 미만(광고비만큼도 못 판) 캠페인이 있는지 ② 매출 대비 광고비 비율 ③ 원가 등록 여부를 보고, 어떤 캠페인에 왜 늘리는지 설명이 없으면 '설명 부족'으로 봐요.",
    };
  if (c.products.length && !c.metric)
    return {
      checked: `상품별 하루 평균 판매금액 (행사 전 vs 후), 상품 이름이 들어간 검색광고 캠페인의 광고비 · ROAS`,
      criterion: "하루 평균 판매가 20% 이상 늘면 '근거 충분', 그 상품 광고의 ROAS가 100% 미만이면 판매가 늘었어도 '과장 가능'으로 봐요. 데이터가 없으면 '검증 불가'.",
    };
  if (!cmp) return { checked: "행사 전 · 후 비교 기간 데이터", criterion: "비교할 기간 데이터가 없어서 판정하지 않았어요." };
  if ((c.metric === "SALES" || c.metric === "NET_SALES") && c.isChangeRate && c.value)
    return {
      checked: `${periods}의 총매출 · 순매출 (스마트스토어). 원인 표현이 있으면 행사 전 평소 기간${f.baseline ? `(${rangeLabel(f.baseline.start, f.baseline.end)})` : ""}의 매출 흐름도 함께 봤어요.`,
      criterion: "대행사가 말한 증가율과 실제 증가율의 차이가 1%p 또는 3% 이내면 같은 숫자로 봐요. 총매출로만 맞으면 '기준 다름', 둘 다 안 맞으면 '계산 오류'. '덕분에' 같은 표현이 있는데 행사 직전에 이미 매출이 20% 넘게 올라 있었으면 '과장 가능'.",
    };
  if (c.metric === "ROAS" && c.value)
    return {
      checked: `${periods}의 ${c.channel === "GFA" ? "GFA" : "검색광고"} 광고비 · 전환매출로 직접 계산한 ROAS, ${beText}`,
      criterion: "말한 ROAS와 계산값 차이가 1%p 또는 3% 이내면 '일치', 아니면 '계산 오류'. 숫자가 맞아도 '최고' 같은 강조를 하면서 손익분기보다 낮으면 '과장 가능'(원가 미등록이면 '확인 필요').",
    };
  if (c.metric === "AD_REVENUE" && c.value && c.value.unit === "원")
    return {
      checked: `${periods}의 검색광고 + GFA 전환매출 합계, 실제 가게 총매출`,
      criterion: "말한 금액이 두 광고 전환매출 합계와 3%(또는 1만 원) 이내로 같고, 그 합계가 실제 총매출보다 크면 같은 주문을 두 번 셌을 수 있어 '과장 가능'으로 봐요.",
    };
  if (c.metric === "AD_SPEND" && c.value && c.value.unit === "원")
    return { checked: `${periods}의 광고비 (${c.channel === "SA" ? "검색광고" : c.channel === "GFA" ? "GFA" : "검색광고 + GFA"})`, criterion: "말한 광고비와 실제 광고비 차이가 3% 이내면 '일치', 아니면 '계산 오류'." };
  if ((c.metric === "CPC" || c.metric === "CTR" || c.metric === "CVR") && c.value && c.channel !== "ALL")
    return { checked: `행사 후 기간의 ${c.channel === "SA" ? "검색광고" : "GFA"} ${c.metric}`, criterion: "말한 값과 실제 값 차이가 5% 이내면 '일치', 아니면 '계산 오류'." };
  if (c.causalWords.length || c.hypeWords.length)
    return { checked: "문장에 쓰인 표현", criterion: "숫자 없이 '덕분에 · 대폭' 같은 해석만 있으면 맞다 틀리다 판정할 수 없어 '확인 필요'로 둬요." };
  return { checked: "문장에서 확인할 숫자를 찾지 못했어요", criterion: "비교할 숫자가 없어 '검증 불가'로 둬요." };
}

// ───────────────────────── 공통 점검 항목 (기획서 §20) ─────────────────────────

function buildChecks(text: string, claims: Claim[], f: VerificationFacts): CheckItem[] {
  const cmp = f.comparison;
  const checks: Omit<CheckItem, "criterion">[] = [];
  const trend = preTrend(f);
  const below = campaignsBelowRoas(f.campaigns, 100);

  if (cmp) {
    checks.push({
      key: "period",
      label: "비교 기간이 적절한가",
      verdict: cmp.pre.days !== cmp.post.days ? (trend && trend.growth > 20 ? "NEEDS_CHECK" : "BASIS_DIFF") : "MATCH",
      easy:
        cmp.pre.days !== cmp.post.days
          ? `행사 전 ${cmp.pre.days}일과 행사 후 ${cmp.post.days}일을 비교해요. 날짜 수가 달라서 합계가 아니라 '하루 평균'으로 비교해야 맞아요.${trend && trend.growth > 20 ? " 또 비교한 '행사 전 3일'은 평소보다 이미 매출이 높던 기간이에요." : ""}`
          : "같은 길이의 기간끼리 비교했어요.",
      evidence: [
        `행사 전: ${rangeLabel(cmp.pre.start, cmp.pre.end)} (${cmp.pre.days}일)`,
        `행사 후: ${rangeLabel(cmp.post.start, cmp.post.end)} (${cmp.post.days}일)`,
        ...(trend ? [`평소(${rangeLabel(f.baseline!.start, f.baseline!.end)}) 하루 평균 ${won(trend.baselineAvg)} → 행사 직전 ${won(trend.preAvg)}`] : []),
      ],
    });

    checks.push({
      key: "double_count",
      label: "광고 전환이 중복으로 세어졌을 가능성",
      verdict: cmp.postAds.conversionRevenueExceedsSales ? "NEEDS_CHECK" : "MATCH",
      easy: cmp.postAds.conversionRevenueExceedsSales
        ? "검색광고와 GFA가 말하는 광고 매출을 더하면 실제 가게 매출보다 커요. 같은 주문을 두 광고가 각자 자기 덕분이라고 셌을 가능성이 있어요. (이것만으로 중복이라고 확정할 수는 없어요.)"
        : "광고 매출 합계가 실제 매출을 넘지 않아요.",
      evidence: [
        `광고 전환매출 단순 합계 ${won(cmp.postAds.conversionRevenueSimpleSum)} vs 실제 총매출 ${won(cmp.post.grossSales)} (차이 ${won(cmp.postAds.conversionRevenueOverGross, { sign: true })})`,
      ],
    });

    const ratio = v(cmp.postAds.adCostRatio);
    checks.push({
      key: "real_sales",
      label: "실제 매출 대비 광고 성과",
      verdict: ratio !== null && ratio > 30 ? "NEEDS_CHECK" : "MATCH",
      easy: `광고 화면의 ROAS 말고, 실제 가게 매출로 보면 광고비 1원당 순매출 ${times(v(cmp.postAds.merNet))}예요(MER). 순매출 중 ${percent(ratio)}가 광고비로 나가요.${ratio !== null && ratio > 30 ? " 과일처럼 원가가 큰 상품에서는 높은 편이라 이익이 거의 안 남을 수 있어요." : ""}`,
      evidence: [
        `하루 평균 순매출 ${won(cmp.post.netSales)} − 광고비 ${won(cmp.postAds.totalSpend)} = ${won(cmp.postAds.netAfterAdSpend)} (상품 원가 · 배송비를 빼기 전 금액)`,
      ],
    });

    checks.push({
      key: "event_effect",
      label: "행사 효과를 너무 크게 해석했는가",
      verdict: trend && trend.growth > 20 ? "EXAGGERATED" : "NEEDS_CHECK",
      easy:
        trend && trend.growth > 20
          ? "행사 전부터 매출이 이미 오르고 있었어요. 행사 효과는 '행사 후 - 행사 전' 전체가 아니라 그중 일부일 가능성이 커요."
          : "행사 효과를 확인하려면 행사를 안 한 상품이나 지난해 같은 시기와도 비교해야 해요.",
      evidence: trend ? [`행사 전 3일 하루 평균이 그 전주보다 ${percent(trend.growth, 0, true)} 높았어요.`] : [],
    });

    const rpp = v(cmp.revenuePerPaymentChange);
    checks.push({
      key: "discount_profit",
      label: "할인 · 광고비를 더 쓴 만큼 남았는가",
      verdict: "NEEDS_CHECK",
      easy: `팔린 건수는 늘었지만 한 건당 금액은 ${percent(rpp, 1, true)} 변했어요. 할인 때문에 싼 옵션 위주로 팔렸을 수 있어요. 원가를 등록하면 실제로 남은 이익을 계산할 수 있어요.`,
      evidence: [
        `상품결제건수 ${cmp.pre.paymentCount}건 → ${cmp.post.paymentCount}건 (${percent(v(cmp.paymentCountChange), 1, true)})`,
        `건당 매출 ${won(v(cmp.revenuePerPaymentPre))} → ${won(v(cmp.revenuePerPaymentPost))}`,
        `판매자 부담 할인 하루 ${won(cmp.pre.sellerDiscount)} → ${won(cmp.post.sellerDiscount)}`,
      ],
    });
  }

  if (f.campaigns.length) {
    checks.push({
      key: "low_efficiency",
      label: "효율 낮은 광고를 계속 켜 둔 이유",
      verdict: below.campaigns.length ? "INSUFFICIENT_EXPLANATION" : "MATCH",
      easy: below.campaigns.length
        ? `광고비보다 광고로 팔린 금액이 적은 캠페인이 ${below.campaigns.length}개 켜져 있어요. 왜 켜 두는지 이유를 들어야 해요.`
        : "광고비보다 못 파는 캠페인은 없어요.",
      evidence: below.campaigns.map((x) => `${x.name}: 광고비 ${won(x.spend)}, ROAS ${percent(x.roas, 0)}`),
    });
  }

  const conversionAmbiguous = claims.some((c) => c.mentionsConversionWithoutPurchase);
  checks.push({
    key: "purchase_vs_all",
    label: "'구매' 전환과 '전체' 전환을 구분했는가",
    verdict: conversionAmbiguous ? "NEEDS_CHECK" : /구매\s*전환|구매완료/.test(text) ? "MATCH" : "UNVERIFIABLE",
    easy: conversionAmbiguous
      ? "'전환'에는 장바구니 담기 · 찜 같은 것도 들어갈 수 있어요. 실제 '구매완료' 기준 숫자인지 확인하세요."
      : "구매 전환 여부를 따로 언급하지 않았어요.",
    evidence: [],
  });

  checks.push({
    key: "off_campaigns",
    label: "꺼진(OFF) 캠페인 비용이 빠지지 않았는가",
    verdict: f.hasOffCampaignData ? "MATCH" : "UNVERIFIABLE",
    easy: f.hasOffCampaignData
      ? "기간 중 꺼진 캠페인 비용까지 포함해 비교했어요."
      : "지금은 기간 중 꺼진 캠페인 데이터가 없어요. 검색광고 API 를 연결하면 자동으로 확인할 수 있어요.",
    evidence: [],
  });

  checks.push({
    key: "soldout",
    label: "품절 상품 영향이 반영됐는가",
    verdict: f.hasInventoryData ? "MATCH" : "UNVERIFIABLE",
    easy: f.hasInventoryData ? "재고 데이터로 확인했어요." : "재고 · 품절 데이터가 없어요. 스마트스토어 API 를 연결하면 확인할 수 있어요.",
    evidence: [],
  });

  return checks.map((c) => ({ ...c, criterion: CHECK_CRITERIA[c.key] ?? "" }));
}

const CHECK_CRITERIA: Record<string, string> = {
  period: "행사 전 · 후 날짜 수가 같으면 '일치'. 다르면 합계가 아닌 하루 평균으로 비교해야 해서 '기준 다름', 행사 직전이 평소보다 20% 넘게 높았으면 '확인 필요'.",
  double_count: "검색광고 + GFA 전환매출 합계가 실제 총매출보다 크면 '확인 필요' (중복일 가능성, 확정은 아님).",
  real_sales: "순매출 중 광고비 비율이 30%를 넘으면 '확인 필요' (원가가 큰 과일은 이익이 거의 안 남을 수 있음).",
  event_effect: "행사 직전 3일 하루 평균이 그 전 평소보다 20% 넘게 높았으면 '과장 가능', 아니면 비교 대상이 더 필요해 '확인 필요'.",
  discount_profit: "원가 없이 이익을 판정할 수 없어 항상 '확인 필요'. 건당 매출 · 할인 변화를 근거로 보여 줘요.",
  low_efficiency: "ROAS 100% 미만(광고비만큼도 못 판) 캠페인이 하나라도 있으면 '설명 부족'.",
  purchase_vs_all: "'전환'이라고만 쓰고 '구매'를 밝히지 않았으면 '확인 필요', '구매 전환 · 구매완료'라고 썼으면 '일치'.",
  off_campaigns: "기간 중 꺼진 캠페인 데이터가 있으면 포함해 비교('일치'), 없으면 '검증 불가'.",
  soldout: "재고 데이터가 있으면 확인('일치'), 없으면 '검증 불가'.",
};


// ───────────────────────── 보고서에 빠진 나쁜 소식 ─────────────────────────

function omittedNegatives(text: string, f: VerificationFacts): { list: string[]; watch: WatchItem[] } {
  const cmp = f.comparison;
  const list: string[] = [];
  const watch: WatchItem[] = [];
  const below = campaignsBelowRoas(f.campaigns, 100);
  const mentioned = (re: RegExp) => re.test(text);

  const admitsLow = splitSentences(text).some(
    (s) => below.campaigns.some((c) => s.includes(c.name)) && /(낮|저조|부진|손해|미달|미만|비효율)/.test(s),
  );
  if (below.campaigns.length && !admitsLow) {
    list.push(`광고비보다 덜 판 캠페인 ${below.campaigns.length}개(${below.campaigns.map((c) => c.name).join(", ")}) 이야기가 없어요.`);
    watch.push({
      title: "돈만 쓰고 덜 파는 광고",
      easy: `${below.campaigns.map((c) => c.name).join(", ")} 광고는 쓴 광고비보다 광고로 팔린 금액이 적어요. 특히 ROAS 0%인 광고는 돈을 썼는데 광고로는 하나도 안 팔렸다는 뜻이에요.`,
      evidence: below.campaigns.map((c) => `${c.name}: 광고비 ${won(c.spend)}, ROAS ${percent(c.roas, 0)}`),
      impactWon: below.spendSum.toNumber(),
      impactLabel: `${f.campaignPeriod ? rangeLabel(f.campaignPeriod.start, f.campaignPeriod.end) + " " : ""}광고비 ${won(below.spendSum)}`,
    });
  }

  if (cmp) {
    if (cmp.postAds.conversionRevenueExceedsSales) {
      watch.push({
        title: "광고 매출 숫자를 그대로 믿으면 안 돼요",
        easy: "두 광고가 말하는 매출을 더하면 실제 매출보다 커요. 광고 효과가 실제보다 커 보이고 있어요.",
        evidence: [`광고 합계 ${won(cmp.postAds.conversionRevenueSimpleSum)} > 실제 총매출 ${won(cmp.post.grossSales)}`],
        impactWon: cmp.postAds.conversionRevenueOverGross.toNumber() * cmp.post.days,
        impactLabel: `하루 ${won(cmp.postAds.conversionRevenueOverGross)} 실제 매출 초과`,
      });
    }
    const ratio = v(cmp.postAds.adCostRatio);
    if (ratio !== null && ratio > 30) {
      if (!mentioned(/(순매출|광고비\s*비중|광고비율|MER)/)) list.push(`순매출의 ${percent(ratio)}가 광고비라는 얘기가 없어요.`);
      watch.push({
        title: "번 돈의 절반 가까이가 광고비",
        easy: `하루 평균 순매출 ${won(cmp.post.netSales)} 중 ${won(cmp.postAds.totalSpend)}(${percent(ratio)})가 광고비예요. 여기서 과일 원가 · 박스 · 택배비까지 빼면 남는 게 거의 없을 수 있어요.`,
        evidence: [`광고비 빼고 남는 돈(원가 빼기 전): 하루 ${won(cmp.postAds.netAfterAdSpend)}`],
        impactWon: cmp.postAds.totalSpend.toNumber() * cmp.post.days,
      });
    }
    const rpp = v(cmp.revenuePerPaymentChange);
    if (rpp !== null && rpp < -5) {
      if (!mentioned(/(객단가|건당|단가)/)) list.push(`한 건당 판매 금액이 ${percent(Math.abs(rpp), 1)} 줄었다는 얘기가 없어요.`);
      watch.push({
        title: "많이 팔렸지만 한 건당 금액은 줄었어요",
        easy: `결제 건수는 ${percent(v(cmp.paymentCountChange), 1, true)} 늘었는데, 한 건당 금액은 ${percent(rpp, 1, true)}예요. 할인으로 싼 옵션이 많이 팔렸을 수 있어요.`,
        evidence: [`건당 매출 ${won(v(cmp.revenuePerPaymentPre))} → ${won(v(cmp.revenuePerPaymentPost))}`],
        impactWon: Math.abs(D(v(cmp.revenuePerPaymentPre) ?? 0).minus(v(cmp.revenuePerPaymentPost) ?? 0).times(D(cmp.post.paymentCount)).times(cmp.post.days).toNumber()),
      });
    }
    if (cmp.sellerDiscountIncrease.gt(0) && !mentioned(/할인/)) {
      list.push(`할인에 하루 ${won(cmp.sellerDiscountIncrease)}을 더 썼다는 얘기가 없어요.`);
    }
    const net = v(cmp.netSalesChange);
    const gross = v(cmp.grossSalesChange);
    if (net !== null && gross !== null && gross - net > 5 && !mentioned(/순매출/)) {
      list.push(`총매출은 ${percent(gross, 1, true)}지만 순매출은 ${percent(net, 1, true)}라는 얘기가 없어요.`);
    }
    const preCtr = cmp.pre.sa?.ctr;
    const postCtr = cmp.post.sa?.ctr;
    if (preCtr !== undefined && postCtr !== undefined && Number(postCtr) < Number(preCtr) * 0.7 && !mentioned(/(CTR|클릭률)/i)) {
      list.push(`검색광고 클릭률이 ${percent(preCtr, 2)} → ${percent(postCtr, 2)}로 떨어졌다는 얘기가 없어요.`);
    }
    const trend = preTrend(f);
    if (trend && trend.growth > 20) {
      watch.push({
        title: "행사 전부터 매출이 이미 오르고 있었어요",
        easy: "그래서 '행사 덕분에 늘었다'는 말은 반만 맞을 수 있어요. 같은 행사를 또 할지 정할 때 이 점을 꼭 생각해야 해요.",
        evidence: [`평소 하루 ${won(trend.baselineAvg)} → 행사 직전 3일 하루 ${won(trend.preAvg)} (${percent(trend.growth, 0, true)})`],
        impactWon: 0,
      });
    }
  }

  for (const p of f.products) {
    const g = v(dailyAverageGrowth(p.preTotal, p.preDays, p.postTotal, p.postDays));
    if (g !== null && g < 5 && p.preTotal / p.preDays > 100000) {
      watch.push({
        title: `주력 상품 ${p.name} 매출은 거의 그대로예요`,
        easy: `가장 많이 팔리는 ${p.name}는 행사 중에도 하루 평균 판매가 ${percent(g, 1, true)}밖에 안 늘었어요. 행사 효과가 주력 상품까지는 닿지 않았어요.`,
        evidence: [`${p.name} 하루 평균 ${won(p.preTotal / p.preDays)} → ${won(p.postTotal / p.postDays)}`],
        impactWon: p.postTotal / p.postDays,
      });
      if (!text.includes(p.name)) list.push(`가장 많이 팔리는 ${p.name} 매출이 거의 안 늘었다는 얘기가 없어요.`);
    }
  }

  watch.sort((a, b) => b.impactWon - a.impactWon);
  return { list, watch };
}

// ───────────────────────── 대행사에 물어볼 것 · 요청할 것 ─────────────────────────

function buildAsks(results: ClaimResult[], checks: CheckItem[], f: VerificationFacts): AgencyAsk[] {
  const asks: AgencyAsk[] = [];
  const cmp = f.comparison;
  const below = campaignsBelowRoas(f.campaigns, 100);

  if (cmp?.postAds.conversionRevenueExceedsSales)
    asks.push({
      kind: "question",
      text: "검색광고와 GFA 전환매출을 합치면 실제 스토어 매출보다 큽니다. 두 광고가 같은 주문을 중복으로 잡았는지, 각각 전환 인정 기간(클릭 후 며칠, 노출 후 며칠)이 어떻게 되는지 알려 주세요.",
      why: "광고 효과가 부풀려져 보일 수 있어서",
    });
  if (results.some((r) => r.verdict === "EXAGGERATED" && /매출이/.test(r.agencySays)))
    asks.push({
      kind: "question",
      text: `행사 전(${cmp ? rangeLabel(cmp.pre.start, cmp.pre.end) : "비교 기간"})에도 이미 매출이 평소보다 높았습니다. 늘어난 매출 중 행사 때문인 부분과, 주력상품 추가 · 시즌 영향을 어떻게 구분하셨나요?`,
      why: "행사 효과를 과대평가하지 않기 위해",
    });
  if (below.campaigns.length)
    asks.push({
      kind: "question",
      text: `${below.campaigns.map((c) => `${c.name}(ROAS ${percent(c.roas, 0)})`).join(", ")} 캠페인을 계속 켜 두는 이유가 무엇인가요? 각각 언제까지 어떤 수치가 되면 끌지 기준을 알려 주세요.`,
      why: `광고비 ${won(below.spendSum)}이 광고비보다 덜 파는 캠페인에 쓰였어요`,
    });
  if (results.some((r) => r.verdict === "INSUFFICIENT_EXPLANATION"))
    asks.push({
      kind: "request",
      text: "광고비 증액 제안은 캠페인별로 '얼마를, 왜, 늘렸을 때 예상 매출'을 표로 보내 주세요. 증액 전에 효율 낮은 캠페인 정리 계획을 먼저 받고 싶습니다.",
      why: "근거 없이 광고비만 늘어나는 것을 막기 위해",
    });
  if (checks.some((c) => c.key === "purchase_vs_all" && c.verdict !== "MATCH"))
    asks.push({ kind: "request", text: "앞으로 보고서의 전환 · 전환매출은 '구매완료' 기준으로만 적어 주세요.", why: "장바구니 · 찜까지 섞이면 성과가 커 보여서" });
  if (cmp)
    asks.push({
      kind: "request",
      text: "보고서에 광고 화면 ROAS 와 함께 '실제 스토어 순매출 대비 광고비 비율'도 같이 적어 주세요.",
      why: `지금 순매출의 ${percent(v(cmp.postAds.adCostRatio))}가 광고비예요`,
    });
  if (cmp?.pre.sa?.ctr !== undefined && cmp.post.sa?.ctr !== undefined && Number(cmp.post.sa.ctr) < Number(cmp.pre.sa.ctr) * 0.7)
    asks.push({
      kind: "question",
      text: `검색광고 클릭률이 ${percent(cmp.pre.sa.ctr, 2)}에서 ${percent(cmp.post.sa.ctr, 2)}로 떨어졌습니다. 노출만 늘고 클릭이 안 되는 키워드 · 소재가 있는지 확인 부탁드립니다.`,
      why: "클릭률 급락은 광고 문구 · 키워드가 맞지 않는다는 신호일 수 있어서",
    });
  asks.push({
    kind: "request",
    text: "다음 보고서부터 기간 중 꺼진(OFF) 캠페인 비용과 품절 상품 광고비도 빠짐없이 포함해 주세요.",
    why: "비용 누락을 막기 위해",
  });
  return asks;
}

// ───────────────────────── 진입점 ─────────────────────────

export function verifyAgencyReport(text: string, facts: VerificationFacts): VerificationResult {
  const known = Array.from(new Set([...facts.products.map((p) => p.name), ...facts.campaigns.map((c) => c.name)]));
  const claims = extractClaims(text, known);
  const results = claims.map((c) => ({ ...checkClaimInner(c, facts), ...claimBasis(c, facts) }));
  const checks = buildChecks(text, claims, facts);
  const { list, watch } = omittedNegatives(text, facts);
  const asks = buildAsks(results, checks, facts);

  const count = (k: Verdict[]) => results.filter((r) => k.includes(r.verdict)).length;
  const okN = count(["MATCH", "WELL_SUPPORTED"]);
  const exN = count(["EXAGGERATED"]);
  const errN = count(["CALC_ERROR"]);
  const chkN = count(["NEEDS_CHECK", "INSUFFICIENT_EXPLANATION", "BASIS_DIFF"]);

  const headline =
    errN > 0
      ? `대행사 숫자 중 ${errN}개가 실제 데이터와 달라요. 먼저 확인이 필요해요.`
      : exN > 0
        ? `숫자는 대체로 맞지만, ${exN}곳에서 실제보다 좋게 해석했어요.`
        : chkN > 0
          ? "숫자는 맞아요. 다만 근거를 더 받아야 할 부분이 있어요."
          : "대행사 설명이 데이터와 잘 맞아요.";

  const summaryEasy: string[] = [
    `대행사 설명을 ${results.length}개 문장으로 나눠 확인했어요: 맞음 ${okN} · 과장 가능성 ${exN} · 숫자 다름 ${errN} · 확인 필요 ${chkN}.`,
  ];
  if (watch[0]) summaryEasy.push(`가장 먼저 볼 것: ${watch[0].title}.`);
  if (list.length) summaryEasy.push(`보고서에 빠진 나쁜 소식이 ${list.length}개 있어요.`);
  summaryEasy.push("대행사가 일부러 틀리게 썼다는 뜻은 아니에요. 집계 기준이 달라서일 수도 있으니 아래 질문으로 확인해 보세요.");

  const basis: string[] = [];
  if (facts.comparison)
    basis.push(
      `비교 기간: ${facts.comparison.pre.label} vs ${facts.comparison.post.label}`,
      "데이터 출처: 스마트스토어 판매 통계, 네이버 검색광고 · GFA 보고서 집계값",
    );
  if (facts.isDemo) basis.push("데모 데이터(귤타민 홀리데이 이벤트 실제 보고서 집계값)로 계산했어요.");
  if (facts.marginRate === null) basis.push(`상품 원가 미등록 — 손익분기는 이익률 ${percent(facts.exampleMarginRate * 100, 0)} 예시로 계산했어요.`);

  return { headline, summaryEasy, claims: results, checks, mustWatch: watch, omittedNegatives: list, asks, basis, provider: "rules" };
}

// ───────────────────────── 대행사에 보낼 메시지 (어조 선택) ─────────────────────────

export type Tone = "polite" | "concise" | "practitioner" | "ceo" | "strong";
export const TONE_LABEL: Record<Tone, string> = {
  polite: "정중하게",
  concise: "간결하게",
  practitioner: "실무자 스타일",
  ceo: "대표자 스타일",
  strong: "강하게 개선 요청",
};

export function buildAgencyMessage(result: VerificationResult, tone: Tone): string {
  const qs = result.asks.filter((a) => a.kind === "question");
  const rs = result.asks.filter((a) => a.kind === "request");
  const numbered = (xs: AgencyAsk[]) => xs.map((a, i) => `${i + 1}. ${a.text}`).join("\n");
  const open: Record<Tone, string> = {
    polite: "안녕하세요. 보내 주신 리포트 잘 받았습니다. 내부 데이터와 비교해 보다가 몇 가지 확인하고 싶은 점이 있어 정리해 드립니다.",
    concise: "리포트 관련 확인 요청드립니다.",
    practitioner: "리포트 수치를 스토어 · 광고 원본 데이터와 대조했습니다. 아래 항목 확인 부탁드립니다.",
    ceo: "리포트 잘 봤습니다. 광고비 대비 실제로 남는 돈을 기준으로 보고 싶어서, 아래 부분은 답변을 받고 다음 결정을 하려고 합니다.",
    strong: "리포트를 실제 데이터와 비교한 결과, 개선이 꼭 필요한 부분이 확인되어 아래와 같이 요청드립니다. 답변 전까지 광고비 증액은 보류하겠습니다.",
  };
  const close: Record<Tone, string> = {
    polite: "바쁘신 중에 번거롭게 해 드려 죄송합니다. 확인 부탁드립니다. 감사합니다.",
    concise: "회신 부탁드립니다.",
    practitioner: "원본 데이터(캠페인별 · 일별)도 함께 보내 주시면 바로 대조하겠습니다.",
    ceo: "이번 주 안에 답변 주시면 다음 달 예산에 반영하겠습니다.",
    strong: "다음 주 보고서부터는 위 기준을 반영해 주시고, 개선 계획을 날짜와 함께 보내 주시기 바랍니다.",
  };
  const parts = [open[tone]];
  if (tone !== "concise" && result.mustWatch.length) {
    parts.push(`[저희가 확인한 내용]\n${result.mustWatch.slice(0, 3).map((w) => `- ${w.title}${w.impactLabel ? ` (${w.impactLabel})` : ""}`).join("\n")}`);
  }
  if (qs.length) parts.push(`[확인 부탁드리는 점]\n${numbered(qs)}`);
  if (rs.length) parts.push(`[요청드리는 점]\n${numbered(rs)}`);
  parts.push(close[tone]);
  return parts.join("\n\n");
}
