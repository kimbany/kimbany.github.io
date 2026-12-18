/**
 * 이벤트 효과 진단 (기획서 §15) — 관측된 변화와 인과적 추정을 구분해서 답한다.
 * 데이터가 부족하면 "잠정" 으로 표시한다.
 */
import { dailyAverageGrowth } from "../calc/event";
import type { VerificationFacts } from "../agency/verify";
import { addDays } from "../data/period";
import { percent, won } from "../format";

export type Confidence = "확인된 사실" | "추정" | "가설" | "데이터 부족";

export interface DiagnosisAnswer {
  question: string;
  answer: string;
  confidence: Confidence;
  evidence: string[];
  /** '데이터 부족' · '추정'일 때 더 정확히 답하려면 필요한 데이터 (무엇 · 어디서 · 언제) */
  needed?: { what: string; where: string; href?: string }[];
}

export type EventOutcome = "매출 및 이익 동반 증가" | "매출 증가 및 이익 감소" | "신규 고객 확보 효과" | "광고 의존도 상승" | "할인 효과 미흡" | "추가 데이터 필요";

export interface EventDiagnosis {
  answers: DiagnosisAnswer[];
  outcomes: EventOutcome[];
  /** 결과 분류마다 왜 그렇게 분류했는지 */
  outcomeReasons: Partial<Record<EventOutcome, string>>;
  provisional: boolean;
  provisionalReasons: string[];
}

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const COST_NEED = { what: "상품 원가 (과일 매입가) · 포장비 · 택배비", where: "상품 원가 관리 화면에서 상품 옵션마다 등록", href: "/costs" };

const n = (c: { ok: boolean; value?: { toNumber(): number } }) => (c.ok && c.value ? c.value.toNumber() : null);

export function diagnoseEvent(f: VerificationFacts): EventDiagnosis | null {
  const c = f.comparison;
  if (!c) return null;
  const answers: DiagnosisAnswer[] = [];
  const provisionalReasons: string[] = [];
  if (c.pre.days < 7 || c.post.days < 7) provisionalReasons.push(`비교 기간이 짧아요 (전 ${c.pre.days}일 · 후 ${c.post.days}일). 요일 효과가 섞일 수 있어요.`);
  if (f.marginRate === null) provisionalReasons.push("상품 원가가 없어 실제 이익은 계산하지 못했어요.");
  provisionalReasons.push("비행사 상품 · 지난해 같은 행사와의 비교 데이터가 없어 '행사가 없었다면' 매출은 추정할 수 없어요.");

  const gross = n(c.grossSalesChange);
  const net = n(c.netSalesChange);
  const trendPre =
    f.baseline &&
    (() => {
      const b = f.dailySales.filter((d) => d.date >= f.baseline!.start && d.date <= f.baseline!.end);
      const p = f.dailySales.filter((d) => d.date >= c.pre.start && d.date <= c.pre.end);
      if (!b.length || !p.length) return null;
      const ba = b.reduce((a, x) => a + x.value, 0) / b.length;
      const pa = p.reduce((a, x) => a + x.value, 0) / p.length;
      return { ba, pa, g: ((pa - ba) / ba) * 100 };
    })();

  answers.push({
    question: "이벤트를 하는 동안 실제로 더 많이 팔렸나요?",
    answer:
      gross !== null
        ? `네. 하루 평균 총매출이 ${percent(gross, 1, true)}, 순매출이 ${percent(net, 1, true)} 늘었어요. 결제 건수는 ${percent(n(c.paymentCountChange), 1, true)}예요.`
        : "비교할 매출 데이터가 없어요.",
    confidence: gross !== null ? "확인된 사실" : "데이터 부족",
    evidence: [`총매출 ${won(c.pre.grossSales)} → ${won(c.post.grossSales)} (하루 평균)`],
  });

  answers.push({
    question: "이벤트가 없었어도 매출이 올랐을 가능성이 있나요?",
    answer:
      trendPre && trendPre.g > 20
        ? `가능성이 커요. 행사 시작 전 3일이 이미 그 전 주보다 하루 평균 ${percent(trendPre.g, 0, true)} 높았어요. 행사 전에 주력상품 추가 같은 변화가 있었고, 12월은 과일 선물 시즌이에요. 행사 효과는 늘어난 매출의 일부로 보는 게 안전해요.`
        : "행사 전 흐름을 비교할 데이터가 부족해요.",
    confidence: trendPre ? "추정" : "데이터 부족",
    needed: trendPre
      ? undefined
      : [
          {
            what: f.baseline ? `행사 전 평소 기간(${md(f.baseline.start)}~${md(f.baseline.end)})의 날짜별 매출` : "행사 전 평소 기간의 날짜별 매출",
            where: "스마트스토어 주문은 지난 60일까지 자동으로 들어와요. 그보다 이전이면 데이터 관리에서 스마트스토어 일별 매출 파일 업로드",
            href: "/data",
          },
        ],
    evidence: trendPre ? [`평소 하루 ${won(trendPre.ba)} → 행사 직전 하루 ${won(trendPre.pa)}`, ...f.changes.filter((x) => x.date < c.post.start).map((x) => `${x.date} ${x.description}`)] : [],
  });

  const adInc = c.adSpendIncrease.toNumber();
  answers.push({
    question: "광고비를 더 써서 매출이 늘어난 건가요?",
    answer: `광고비도 하루 ${won(adInc, { sign: true })}(${percent(n(c.adSpendChange), 1, true)}) 늘었어요. 매출 증가와 광고비 증가가 같이 일어나서, 어느 쪽 덕분인지 데이터만으로는 나눌 수 없어요. 광고 플랫폼이 말하는 광고 매출은 실제 매출보다 커서 그대로 믿기 어려워요.`,
    confidence: "가설",
    evidence: [`광고비 ${won(c.preAds.totalSpend)} → ${won(c.postAds.totalSpend)} (하루 평균)`, `광고 전환매출 단순합 ${won(c.postAds.conversionRevenueSimpleSum)} vs 실제 총매출 ${won(c.post.grossSales)}`],
  });

  answers.push({
    question: "할인을 늘린 만큼 이익이 더 남았나요?",
    answer: `할인(하루 ${won(c.sellerDiscountIncrease, { sign: true })})과 광고비(하루 ${won(adInc, { sign: true })})로 하루 ${won(c.extraCostIncrease)}을 더 썼고, 순매출은 하루 ${won(Number(c.post.netSales) - Number(c.pre.netSales), { sign: true })} 늘었어요. 늘어난 순매출에서 과일 원가 · 포장 · 배송비를 빼면 남는 게 더 쓴 돈보다 적을 수 있어요. 원가를 등록하면 정확히 계산돼요.`,
    confidence: f.marginRate === null ? "데이터 부족" : "추정",
    evidence: [
      `더 쓴 돈: 할인 하루 ${won(c.sellerDiscountIncrease, { sign: true })} + 광고비 하루 ${won(adInc, { sign: true })}`,
      `늘어난 순매출: 하루 ${won(Number(c.post.netSales) - Number(c.pre.netSales), { sign: true })}`,
    ],
    needed: f.marginRate === null ? [{ ...COST_NEED, what: `${COST_NEED.what} — 늘어난 순매출에서 이것들을 빼야 '실제로 더 남은 돈'이 나와요` }] : undefined,
  });

  const rpp = n(c.revenuePerPaymentChange);
  answers.push({
    question: "구매는 늘었는데 매출은 왜 그만큼 안 늘었나요? 싼 옵션에 몰렸나요?",
    answer:
      rpp !== null && rpp < 0
        ? `결제 건수는 ${percent(n(c.paymentCountChange), 1, true)}인데 건당 금액은 ${percent(rpp, 1, true)}예요. 할인가로 팔렸거나 싼 옵션 · 소용량이 많이 팔렸을 가능성이 있어요. 아래 '옵션별 판매 변화' 표에서 어떤 옵션이 많이 팔렸는지 확인할 수 있어요.`
        : "건당 금액이 줄지 않았어요.",
    confidence: rpp !== null ? "추정" : "데이터 부족",
    needed: rpp !== null && rpp < 0 ? [{ what: "옵션별로 몇 개 팔렸는지 (행사 전 vs 행사 기간)", where: "이 화면 아래 '옵션별 판매 변화' 표 (스마트스토어 주문으로 자동 계산)", href: "#options" }] : undefined,
    evidence: [`건당 매출 ${won(n(c.revenuePerPaymentPre))} → ${won(n(c.revenuePerPaymentPost))}`],
  });

  const prods = f.products
    .map((p) => ({ ...p, diff: p.postTotal / p.postDays - p.preTotal / p.preDays, g: n(dailyAverageGrowth(p.preTotal, p.preDays, p.postTotal, p.postDays)) }))
    .sort((a, b) => b.diff - a.diff);
  if (prods.length) {
    const top = prods[0];
    const main = [...prods].sort((a, b) => b.preTotal / b.preDays - a.preTotal / a.preDays)[0];
    answers.push({
      question: "어떤 상품이 매출 상승을 이끌었나요?",
      answer: `${top.name}가 하루 평균 ${won(top.diff, { sign: true })}로 가장 많이 늘었어요.${prods
        .filter((p) => p.preTotal === 0 && p.postTotal > 0)
        .map((p) => ` ${p.name}는 행사 전엔 안 팔리다 새로 팔리기 시작했어요.`)
        .join("")}`,
      confidence: "확인된 사실",
      evidence: prods.slice(0, 4).map((p) => `${p.name}: ${won(p.preTotal / p.preDays)} → ${won(p.postTotal / p.postDays)}`),
    });
    answers.push({
      question: "주요 상품 매출은 왜 크게 늘지 않았나요?",
      answer:
        main.g !== null && main.g < 5
          ? `가장 많이 팔리는 ${main.name}는 ${percent(main.g, 1, true)}로 거의 그대로예요. 행사 할인 · 광고가 ${main.name}에 충분히 걸렸는지, 품절이나 가격 경쟁 문제는 없었는지 확인이 필요해요.`
          : `주력 상품 ${main.name}도 ${percent(main.g, 1, true)} 늘었어요.`,
      confidence: main.g !== null && main.g < 5 ? "가설" : "확인된 사실",
      evidence: [],
    });
  }

  answers.push({
    question: "행사가 끝나도 매출이 유지될까요? 다시 할 가치가 있나요?",
    answer: "행사 종료 후 데이터가 쌓이면 알려 드릴게요. 지금 판단으로는 원가를 등록해 이익을 확인한 뒤, 광고비 낭비 캠페인을 정리한 상태에서 다시 해 보는 걸 권해요.",
    confidence: "데이터 부족",
    evidence: [],
    needed: [
      (() => {
        const end = f.eventEnd ?? c.post.end;
        const ready = addDays(end, c.post.days + 1);
        return {
          what: `행사가 끝난 뒤(${md(addDays(end, 1))}부터) ${c.post.days}일 동안의 매출 — 행사 전 · 행사 기간과 같은 길이로 비교해요`,
          where: `따로 할 일은 없어요. 매시 자동 수집으로 쌓이고, ${md(ready)}부터 판단할 수 있어요`,
        };
      })(),
      ...(f.marginRate === null ? [{ ...COST_NEED, what: `${COST_NEED.what} — '다시 할 가치'는 매출이 아니라 남은 돈으로 판단해야 해요` }] : []),
    ],
  });

  const outcomes: EventOutcome[] = [];
  const ratio = n(c.postAds.adCostRatio);
  const preRatio = n(c.preAds.adCostRatio);
  if (ratio !== null && preRatio !== null && ratio > preRatio) outcomes.push("광고 의존도 상승");
  if (rpp !== null && rpp < -5 && (net ?? 0) < (gross ?? 0)) outcomes.push("할인 효과 미흡");
  if (f.marginRate === null) outcomes.push("추가 데이터 필요");
  const outcomeReasons: Partial<Record<EventOutcome, string>> = {
    "광고 의존도 상승": `순매출 중 광고비 비율이 ${percent(preRatio)} → ${percent(ratio)}로 올랐어요.`,
    "할인 효과 미흡": `건당 매출이 ${percent(rpp, 1, true)} 줄었고, 순매출 증가(${percent(net, 1, true)})가 총매출 증가(${percent(gross, 1, true)})보다 작아요.`,
    "추가 데이터 필요": "상품 원가 · 포장비 · 택배비가 없어 행사로 실제 이익이 늘었는지 줄었는지 판단하지 못했어요. 상품 원가 관리에서 등록하면 이 분류가 '이익 증가' 또는 '이익 감소'로 바뀌어요.",
  };

  return { answers, outcomes, outcomeReasons, provisional: provisionalReasons.length > 0, provisionalReasons };
}
