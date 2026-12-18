/**
 * AI 키가 없을 때의 규칙 기반 답변. 계산된 사실(context)만으로 답한다.
 */
import type { ChatAnswer } from "./chat-schema";
import type { FunnelResult } from "@/lib/analysis/funnel";
import { percent, won } from "@/lib/format";

type Ctx = {
  period: { start: string; end: string };
  connections?: { commerce: boolean; searchAd: boolean; gfa: boolean; visits: boolean };
  funnel?: FunnelResult;
  channels?: (
    | { brand: string; ok: true; range: { start: string; end: string }; compare: { start: string; end: string } | null; summary: string; findings: { level: string; title: string; checked: string; conclusion: string }[]; criteria: string[] }
    | { brand: string; ok: false; missingDays: string[] }
  )[];
  summary: { grossSales: string | null; netSales: string | null; adSpend: string | null; adRevenueSimpleSum: string | null; adCostRatioPct: string | null; mer: string | null };
  brandsDetail: ({
    brand: string;
    mustWatch: { title: string; easy: string; evidence: string[] }[];
    campaigns: { name: string; spend: string | null; roas: string | null }[];
    lowCampaigns: string[];
    lowCampaignSpend: string;
    eventDiagnosis: { q: string; a: string; confidence: string; needed?: string[] }[];
    costRegistered: boolean;
  } | null)[];
  dataSource: string;
};

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

export function ruleAnswer(question: string, ctx: Ctx): ChatAnswer {
  const q = question.replace(/\s+/g, "");
  const b = ctx.brandsDetail.filter((x): x is NonNullable<typeof x> => x !== null);
  // 실제로 빠진 것만 '더 필요한 데이터'에 적는다
  const cn = ctx.connections;
  const neededData = [
    b.some((x) => !x.costRegistered) ? "상품 원가 (상품 원가 관리 화면)" : null,
    cn && !cn.commerce ? "주문 · 옵션 상세 (설정에서 스마트스토어 커머스 API 연결)" : null,
    cn && !cn.searchAd ? "검색광고 숫자 (설정에서 검색광고 API 연결)" : null,
    cn && !cn.gfa ? "GFA 광고비 (데이터 관리에서 GFA 보고서 업로드)" : null,
    cn && !cn.visits ? "이 기간 방문수 (데이터 관리에서 스마트스토어 통계 파일 업로드)" : null,
  ].filter((x): x is string => x !== null);
  const period = `${ctx.period.start} ~ ${ctx.period.end}`;
  const base: ChatAnswer = { answer: "", checked: [], criteria: [], conclusion: "", facts: [], estimates: [], hypotheses: [], neededData, links: [] };
  if (!b.length) {
    return {
      ...base,
      answer: "분석할 데이터가 아직 없어요. 데이터 관리에서 보고서를 올리거나 설정에서 네이버 API 를 연결해 주세요.",
      checked: [`${period} 선택한 브랜드의 매출 · 광고 데이터`],
      conclusion: "확인할 데이터가 없어 판단하지 않았어요.",
      links: [{ label: "설정 · API 연결", href: "/settings" }] };
  }

  if (has(q, "낭비", "줄이려면", "감액", "줄여", "아깝")) {
    const lines = b.flatMap((x) => x.campaigns.filter((c) => Number(c.roas) < 100).map((c) => `${x.brand} ${c.name}: 광고비 ${won(c.spend)}, ROAS ${percent(c.roas, 0)}`));
    return {
      ...base,
      answer: lines.length
        ? `광고비보다 덜 판 캠페인부터 줄이는 게 순서예요. ${b.map((x) => `${x.brand}: ${x.lowCampaigns.join(", ")} (합계 ${won(x.lowCampaignSpend)})`).join(" / ")}. 특히 ROAS 0%는 돈만 쓰고 광고로는 하나도 안 팔린 거예요. 끄기 전에 대행사에 '왜 켜 두는지'를 먼저 물어보세요.`
        : "광고비보다 덜 판 캠페인은 없어요.",
      checked: [`캠페인별 광고비 · ROAS (대행사 검증과 같은 최근 캠페인 집계 기간)`],
      criteria: ["ROAS 100% 미만 = 쓴 광고비보다 광고로 팔린 금액이 적은 캠페인", "ROAS 0% = 광고로 확인된 판매가 0건"],
      conclusion: lines.length ? `ROAS 100% 미만 캠페인 ${lines.length}개가 먼저 줄일 후보예요. 다만 끄기 전에 목적을 확인해야 해요.` : "광고비보다 덜 판 캠페인은 없어요.",
      facts: lines,
      hypotheses: ["ROAS 가 낮아도 브랜드 검색 · 신규 고객 확보 같은 다른 목적일 수 있어요. 대행사에 목적을 확인하세요."],
      links: [{ label: "검색광고 캠페인 표", href: "/sa" }, { label: "대행사 질문 만들기", href: "/agency" }],
    };
  }
  if (has(q, "늘리면", "2배", "증액", "더쓰", "더 쓰")) {
    return {
      ...base,
      answer: `지금은 순매출의 ${percent(ctx.summary.adCostRatioPct)}를 광고비로 쓰고 있어요. 광고비를 늘리면 클릭당 비용이 오르는 경우가 많아서 매출이 같은 비율로 늘지 않아요. 원가를 넣으면 '손익분기 ROAS'가 나오고, 그보다 ROAS가 높은 캠페인만 늘리는 게 안전해요. 시뮬레이션 화면에서 보수적 · 기본 · 낙관적으로 미리 계산해 보세요.`,
      checked: [`${period} 순매출(스마트스토어)과 총 광고비(검색광고 + GFA)`, `상품 원가 등록 여부`],
      criteria: ["MER(순매출 ÷ 광고비)과 매출 대비 광고비 비율로 지금 효율을 봐요", "원가가 있으면 손익분기 ROAS보다 높은 캠페인만 늘리는 게 안전하다고 봐요"],
      conclusion: `지금 매출 대비 광고비가 ${percent(ctx.summary.adCostRatioPct)}라, 원가를 확인하기 전에는 늘리는 걸 권하기 어려워요.`,
      facts: [`광고비 ${won(ctx.summary.adSpend)}, 순매출 ${won(ctx.summary.netSales)}, MER ${ctx.summary.mer ?? "-"}배`],
      estimates: ["광고비를 늘리면 같은 효율이 유지되지 않을 가능성이 커요."],
      links: [{ label: "광고비 시뮬레이션", href: "/simulation" }, { label: "수익성 분석", href: "/profitability" }],
    };
  }
  // 광고 문제인지 상세페이지 · 가게 문제인지 (단계별 진단) — '행사' 보다 먼저 본다
  if (ctx.funnel && has(q, "상세페이지", "상세", "전환율", "문제인지", "어디서", "어느단계", "단계", "퍼널", "광고의문제", "광고문제", "광고탓", "클릭률", "유입", "경로", "채널")) {
    const f = ctx.funnel;
    const rows = f.stages.filter((x) => x.pre !== null || x.post !== null);
    const ch = (ctx.channels ?? []).filter((c): c is Extract<NonNullable<Ctx["channels"]>[number], { ok: true }> => c.ok);
    const chMissing = (ctx.channels ?? []).filter((c) => !c.ok);
    const chProblems = ch.flatMap((c) => c.findings.filter((x) => x.level === "bad" || x.level === "warn").map((x) => `[${c.brand}] ${x.title} — ${x.conclusion}`));
    const chText = ch.length
      ? ` 유입 경로별로 보면: ${ch.map((c) => `${c.brand} ${c.summary}`).join(" ")}`
      : "";
    const needs = f.needed.filter((n) => !(ch.length && n.what.includes("유입 경로별")));
    return {
      ...base,
      answer: `${f.pre.label}(${f.pre.start}~${f.pre.end})과 ${f.post.label}(${f.post.start}~${f.post.end})을 노출 → 클릭 → 방문 → 구매 단계로 나눠 비교했어요. ${f.conclusion}${f.findings.length > 1 ? " " + f.findings.slice(1).join(" ") : ""}${chText}`,
      checked: [
        `${f.pre.label} ${f.pre.start}~${f.pre.end} vs ${f.post.label} ${f.post.start}~${f.post.end} (하루 평균 · 비율)`,
        "광고 쪽: 검색광고 노출 · 클릭률 · 클릭당 비용 · 광고 전환율 · ROAS",
        "가게 쪽: 스토어 방문수 · 구매전환율(결제건수 ÷ 방문수) · 건당 결제금액",
        ...(ch.length ? ["유입 경로별: 경로마다 방문수 · 구매전환율 · 결제 1건당 금액 (스마트스토어 통계 업로드)"] : []),
      ],
      criteria: [...f.criteria, ...(ch[0]?.criteria ?? [])],
      conclusion: `판정: ${f.verdict}. ${f.conclusion}${ch.length ? ` 유입 경로별: ${ch.map((c) => c.summary).join(" ")}` : ""}`,
      facts: [
        ...rows.map((x) => `[${x.side}] ${x.label}: ${x.pre ?? "숫자 없음"} → ${x.post ?? "숫자 없음"}${x.change !== null ? ` (${x.change > 0 ? "+" : ""}${x.change}%)` : ""}`),
        ...ch.flatMap((c) => c.findings.slice(0, 5).map((x) => `[${c.brand} 유입] ${x.checked}`)),
      ],
      hypotheses: [...f.findings, ...chProblems],
      neededData: [
        ...chMissing.map((c) => `${c.brand} 유입 경로별 표 — 빠진 날: ${c.missingDays.join(", ")} — 채우는 법: 스마트스토어 통계 › 유입 경로별 (일별)을 데이터 관리에서 '스마트스토어 유입 경로별'로 올려 주세요`),
        ...needs.map((n) => `${n.what} — 왜: ${n.why} — 채우는 법: ${n.how}${n.supported ? "" : " (지금은 사이트에서 받을 수 없어요)"}`),
      ],
      links: [{ label: "고객 및 유입 (경로별 비교)", href: "/traffic" }, { label: "검색광고 SA", href: "/sa" }, { label: "데이터 관리 (업로드)", href: "/data" }, { label: "이벤트 분석", href: "/events" }],
    };
  }
  if (has(q, "행사", "이벤트", "전후", "홀리데이", "세일")) {
    const d = b.flatMap((x) => x.eventDiagnosis);
    return {
      ...base,
      answer: d.slice(0, 3).map((x) => x.a).join(" "),
      checked: ["행사 전 · 후 하루 평균 매출 · 광고비 · 할인 (이벤트 분석에 등록된 행사 기간)"],
      criteria: ["기간 길이가 달라 합계가 아닌 하루 평균으로 비교해요", "행사 직전에 이미 매출이 오르고 있었으면 늘어난 매출을 전부 행사 효과로 보지 않아요"],
      conclusion: d[0]?.a ?? "비교할 행사 데이터가 없어 판단하지 않았어요.",
      facts: d.filter((x) => x.confidence === "확인된 사실").map((x) => x.a),
      estimates: d.filter((x) => x.confidence === "추정").map((x) => x.a),
      hypotheses: d.filter((x) => x.confidence === "가설").map((x) => x.a),
      neededData: dedupeNeeds([...d.flatMap((x) => x.needed ?? []), ...neededData]),
      links: [{ label: "이벤트 분석", href: "/events" }],
    };
  }
  if (has(q, "이익", "남는", "줄었", "손해")) {
    return {
      ...base,
      answer: `매출이 늘어도 이익이 줄 수 있는 이유는 세 가지예요: ① 할인에 더 쓴 돈 ② 늘어난 광고비 ③ 싼 옵션 위주로 팔려 한 건당 금액이 줄어든 것. ${b.flatMap((x) => x.mustWatch).find((w) => w.title.includes("한 건당"))?.easy ?? ""} 정확한 이익은 원가를 등록해야 계산할 수 있어요.`,
      checked: [`${period} 매출 · 할인 · 광고비 · 건당 매출`, "상품 원가 등록 여부"],
      criteria: ["이익 = 순매출 − 원가 − 광고비 − 할인. 원가가 없으면 이익 금액은 계산하지 않아요"],
      conclusion: b.some((x) => !x.costRegistered) ? "원가가 없어 이익이 줄었는지 확정할 수 없어요. 할인 · 광고비 · 건당 매출 변화가 후보예요." : "할인 · 광고비 · 건당 매출 변화를 수익성 화면에서 확인하세요.",
      facts: b.flatMap((x) => x.mustWatch.flatMap((w) => w.evidence)).slice(0, 5),
      links: [{ label: "수익성 분석", href: "/profitability" }, { label: "원가 등록", href: "/costs" }],
    };
  }
  if (has(q, "대행사", "맞는지", "제대로")) {
    return {
      ...base,
      answer: "대행사 보고서나 설명 글을 '광고대행사 검증' 화면에 붙여넣으면, 문장마다 실제 데이터와 맞는지 · 과장된 곳 · 빠진 나쁜 소식 · 물어볼 질문을 정리해 드려요.",
      checked: ["대행사 보고서 없이, 사이트가 계산한 '꼭 봐야 할 것' 목록"],
      criteria: ["대행사 말이 맞는지는 보고서 문장을 실제 데이터와 하나씩 비교해야 판단할 수 있어요"],
      conclusion: "보고서를 붙여넣어야 맞는지 판단할 수 있어요.",
      facts: b.flatMap((x) => x.mustWatch.map((w) => `${x.brand}: ${w.title}`)),
      links: [{ label: "광고대행사 검증", href: "/agency" }],
    };
  }
  if (has(q, "브랜드", "어느", "몽프루이", "귤타민")) {
    return {
      ...base,
      answer: `${b.map((x) => x.brand).join(", ")}의 데이터가 있어요. ${ctx.dataSource}. 브랜드별 매출 · 광고비 · MER 비교는 대시보드 아래 '브랜드별 비교' 표에서 볼 수 있어요. 데이터가 없는 브랜드는 비교하지 않아요.`,
      checked: [`${period} 브랜드별 데이터 유무`],
      conclusion: "데이터가 있는 브랜드끼리만 비교해요.",
      links: [{ label: "통합 대시보드", href: "/dashboard" }],
    };
  }
  // 기본: 왜 안 좋은지 / 오늘 요약 — 기간 숫자 + 규칙에 걸린 '꼭 볼 것'
  const watch = b.flatMap((x) => x.mustWatch.map((w) => ({ ...w, brand: x.brand })));
  const sm = ctx.summary;
  const ratio = sm.adCostRatioPct !== null ? Number(sm.adCostRatioPct) : null;
  const adOver = sm.adRevenueSimpleSum !== null && sm.grossSales !== null && Number(sm.adRevenueSimpleSum) > Number(sm.grossSales);
  const facts = [
    sm.netSales !== null ? `순매출 ${won(sm.netSales)}` : null,
    sm.adSpend !== null ? `총 광고비 ${won(sm.adSpend)}` : null,
    ratio !== null ? `순매출 중 광고비 ${percent(ratio)}` : null,
    sm.mer !== null ? `MER(순매출 ÷ 광고비) ${sm.mer}배` : null,
    sm.adRevenueSimpleSum !== null && sm.grossSales !== null ? `광고 전환매출 합계 ${won(sm.adRevenueSimpleSum)} vs 실제 총매출 ${won(sm.grossSales)}` : null,
    ...watch.slice(0, 3).flatMap((w) => w.evidence.slice(0, 1)),
  ].filter((x): x is string => x !== null);
  const findings = [
    ratio !== null && ratio > 30 ? `매출 대비 광고비가 ${percent(ratio)}로 기준(30%)보다 높아요. 원가 · 택배비를 빼면 남는 게 거의 없을 수 있어요.` : null,
    adOver ? "광고 쪽이 말하는 매출(검색광고 + GFA)이 실제 가게 매출보다 커요. 같은 주문을 두 광고가 각자 셌을 수 있어 광고 성과가 부풀려 보일 수 있어요." : null,
    ...watch.slice(0, 2).map((w) => `${w.title}: ${w.easy}`),
  ].filter((x): x is string => x !== null);
  return {
    ...base,
    answer: findings.length ? findings.join(" ") : "이 기간에는 규칙에 걸린 문제가 없어요.",
    checked: [`${period} 순매출(스마트스토어) · 총 광고비(검색광고 + GFA)`, `${period} 검색광고 캠페인별 광고비 · ROAS`, `${period} 광고 전환매출 합계 vs 실제 총매출`],
    criteria: [
      "매출 대비 광고비 30% 초과면 높음 (과일처럼 원가가 큰 상품 기준)",
      "광고 전환매출 합계가 실제 총매출보다 크면 중복으로 셌을 가능성",
      "ROAS 100% 미만 캠페인 = 광고비만큼도 못 판 광고",
    ],
    conclusion: findings.length ? `먼저 볼 것은 ${findings.length}가지예요: ${findings.map((f) => f.split(/[.:]/)[0]).join(" / ")}.` : "지금 규칙에 걸린 문제는 없어요.",
    facts,
    hypotheses: [
      cn && cn.searchAd && cn.visits
        ? "노출 → 클릭 → 방문 → 구매 중 어디서 손님이 빠지는지는 검색광고 SA 화면(클릭률 · 클릭당 비용)과 대시보드 구매전환율을 함께 보면 짐작할 수 있어요. 단계별로 정확히 이어 붙인 분석은 아직 이 답변에 없어요."
        : "노출 → 클릭 → 방문 → 구매 중 어디서 빠지는지는 검색광고 숫자와 스마트스토어 방문수가 모두 있어야 볼 수 있어요.",
    ],
    links: [{ label: "통합 대시보드", href: "/dashboard" }, { label: "검색광고 캠페인", href: "/sa" }],
  };
}

/** '상품 원가 …' 처럼 같은 데이터를 여러 번 적지 않도록, 앞머리(— 또는 ( 앞)가 같으면 처음 것만 남긴다 */
function dedupeNeeds(xs: string[]) {
  const head = (x: string) => x.split(/ —| \(/)[0].replace(/\s+/g, "").replace(/\(.*$/, "").slice(0, 6);
  const seen = new Set<string>();
  return xs.filter((x) => (seen.has(head(x)) ? false : (seen.add(head(x)), true)));
}
