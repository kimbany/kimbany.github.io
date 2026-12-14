/**
 * AI 키가 없을 때의 규칙 기반 답변. 계산된 사실(context)만으로 답한다.
 */
import type { ChatAnswer } from "./chat-schema";
import { percent, won } from "@/lib/format";

type Ctx = {
  summary: { grossSales: string | null; netSales: string | null; adSpend: string | null; adRevenueSimpleSum: string | null; adCostRatioPct: string | null; mer: string | null };
  brandsDetail: ({
    brand: string;
    mustWatch: { title: string; easy: string; evidence: string[] }[];
    campaigns: { name: string; spend: string | null; roas: string | null }[];
    lowCampaigns: string[];
    lowCampaignSpend: string;
    eventDiagnosis: { q: string; a: string; confidence: string }[];
    costRegistered: boolean;
  } | null)[];
  dataSource: string;
};

const has = (q: string, ...words: string[]) => words.some((w) => q.includes(w));

export function ruleAnswer(question: string, ctx: Ctx): ChatAnswer {
  const q = question.replace(/\s+/g, "");
  const b = ctx.brandsDetail.filter((x): x is NonNullable<typeof x> => x !== null);
  const neededData = b.some((x) => !x.costRegistered) ? ["상품 원가 (상품 원가 관리 화면)", "주문 · 옵션 상세 (스마트스토어 커머스 API 연결)"] : [];
  const base: ChatAnswer = { answer: "", facts: [], estimates: [], hypotheses: [], neededData, links: [] };
  if (!b.length) {
    return { ...base, answer: "분석할 데이터가 아직 없어요. 데이터 관리에서 보고서를 올리거나 설정에서 네이버 API 를 연결해 주세요.", links: [{ label: "설정 · API 연결", href: "/settings" }] };
  }

  if (has(q, "낭비", "줄이려면", "감액", "줄여", "아깝")) {
    const lines = b.flatMap((x) => x.campaigns.filter((c) => Number(c.roas) < 100).map((c) => `${x.brand} ${c.name}: 광고비 ${won(c.spend)}, ROAS ${percent(c.roas, 0)}`));
    return {
      ...base,
      answer: lines.length
        ? `광고비보다 덜 판 캠페인부터 줄이는 게 순서예요. ${b.map((x) => `${x.brand}: ${x.lowCampaigns.join(", ")} (합계 ${won(x.lowCampaignSpend)})`).join(" / ")}. 특히 ROAS 0%는 돈만 쓰고 광고로는 하나도 안 팔린 거예요. 끄기 전에 대행사에 '왜 켜 두는지'를 먼저 물어보세요.`
        : "광고비보다 덜 판 캠페인은 없어요.",
      facts: lines,
      hypotheses: ["ROAS 가 낮아도 브랜드 검색 · 신규 고객 확보 같은 다른 목적일 수 있어요. 대행사에 목적을 확인하세요."],
      links: [{ label: "검색광고 캠페인 표", href: "/sa" }, { label: "대행사 질문 만들기", href: "/agency" }],
    };
  }
  if (has(q, "늘리면", "2배", "증액", "더쓰", "더 쓰")) {
    return {
      ...base,
      answer: `지금은 순매출의 ${percent(ctx.summary.adCostRatioPct)}를 광고비로 쓰고 있어요. 광고비를 늘리면 클릭당 비용이 오르는 경우가 많아서 매출이 같은 비율로 늘지 않아요. 원가를 넣으면 '손익분기 ROAS'가 나오고, 그보다 ROAS가 높은 캠페인만 늘리는 게 안전해요. 시뮬레이션 화면에서 보수적 · 기본 · 낙관적으로 미리 계산해 보세요.`,
      facts: [`광고비 ${won(ctx.summary.adSpend)}, 순매출 ${won(ctx.summary.netSales)}, MER ${ctx.summary.mer ?? "-"}배`],
      estimates: ["광고비를 늘리면 같은 효율이 유지되지 않을 가능성이 커요."],
      links: [{ label: "광고비 시뮬레이션", href: "/simulation" }, { label: "수익성 분석", href: "/profitability" }],
    };
  }
  if (has(q, "행사", "이벤트", "전후", "홀리데이", "세일")) {
    const d = b.flatMap((x) => x.eventDiagnosis);
    return {
      ...base,
      answer: d.slice(0, 3).map((x) => x.a).join(" "),
      facts: d.filter((x) => x.confidence === "확인된 사실").map((x) => x.a),
      estimates: d.filter((x) => x.confidence === "추정").map((x) => x.a),
      hypotheses: d.filter((x) => x.confidence === "가설").map((x) => x.a),
      links: [{ label: "이벤트 분석", href: "/events" }],
    };
  }
  if (has(q, "이익", "남는", "줄었", "손해")) {
    return {
      ...base,
      answer: `매출이 늘어도 이익이 줄 수 있는 이유는 세 가지예요: ① 할인에 더 쓴 돈 ② 늘어난 광고비 ③ 싼 옵션 위주로 팔려 한 건당 금액이 줄어든 것. ${b.flatMap((x) => x.mustWatch).find((w) => w.title.includes("한 건당"))?.easy ?? ""} 정확한 이익은 원가를 등록해야 계산할 수 있어요.`,
      facts: b.flatMap((x) => x.mustWatch.flatMap((w) => w.evidence)).slice(0, 5),
      links: [{ label: "수익성 분석", href: "/profitability" }, { label: "원가 등록", href: "/costs" }],
    };
  }
  if (has(q, "대행사", "맞는지", "제대로")) {
    return {
      ...base,
      answer: "대행사 보고서나 설명 글을 '광고대행사 검증' 화면에 붙여넣으면, 문장마다 실제 데이터와 맞는지 · 과장된 곳 · 빠진 나쁜 소식 · 물어볼 질문을 정리해 드려요.",
      facts: b.flatMap((x) => x.mustWatch.map((w) => `${x.brand}: ${w.title}`)),
      links: [{ label: "광고대행사 검증", href: "/agency" }],
    };
  }
  if (has(q, "브랜드", "어느", "몽프루이", "귤타민")) {
    return {
      ...base,
      answer: `${b.map((x) => x.brand).join(", ")}의 데이터가 있어요. ${ctx.dataSource}. 브랜드별 매출 · 광고비 · MER 비교는 대시보드 아래 '브랜드별 비교' 표에서 볼 수 있어요. 데이터가 없는 브랜드는 비교하지 않아요.`,
      links: [{ label: "통합 대시보드", href: "/dashboard" }],
    };
  }
  // 기본: 왜 안 좋은지 / 오늘 요약
  const watch = b.flatMap((x) => x.mustWatch.map((w) => ({ ...w, brand: x.brand })));
  return {
    ...base,
    answer: `지금 가장 먼저 볼 것은 ${watch
      .slice(0, 3)
      .map((w) => `'${w.title}'`)
      .join(", ")}이에요. ${watch[0]?.easy ?? ""}`,
    facts: watch.slice(0, 4).flatMap((w) => w.evidence.slice(0, 1)),
    hypotheses: ["노출 → 클릭 → 방문 → 구매 단계 중 어디서 빠지는지는 검색광고 API 와 스마트스토어 방문 데이터를 연결하면 더 정확히 볼 수 있어요."],
    links: [{ label: "통합 대시보드", href: "/dashboard" }, { label: "검색광고 캠페인", href: "/sa" }],
  };
}
