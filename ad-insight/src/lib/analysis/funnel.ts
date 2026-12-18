/**
 * 단계별 진단: 노출 → 클릭 → (가게) 방문 → 구매.
 * 두 기간을 비교해 어느 단계에서 나빠졌는지 보고, '광고 쪽' 문제인지 '상세페이지 · 가게 쪽' 문제인지 나눈다.
 * 숫자는 모두 입력으로 받은 실제 값만 쓴다. 비교할 숫자가 없으면 그 단계는 판단하지 않는다.
 */
import { D, changeRate, div, pct } from "../calc/decimal";
import { percent, won } from "../format";

export interface FunnelPeriod {
  label: string;
  start: string;
  end: string;
  days: number;
  /** 검색광고 (기간 합계). 없으면 null */
  sa: { impressions: string; clicks: string; spend: string; conversions: string; revenue: string } | null;
  /** 스마트스토어 (기간 합계) */
  store: { visits: string | null; payments: string | null; gross: string | null };
}

export interface FunnelStage {
  key: "impressions" | "ctr" | "cpc" | "adCvr" | "roas" | "visits" | "storeCvr" | "aov";
  side: "광고" | "가게";
  label: string;
  easy: string;
  pre: string | null;
  post: string | null;
  /** 변화율 % (없으면 null) */
  change: number | null;
}

export interface FunnelNeed {
  what: string;
  why: string;
  how: string;
  /** 지금 사이트가 받을 수 있는지 */
  supported: boolean;
}

export interface FunnelResult {
  pre: FunnelPeriod;
  post: FunnelPeriod;
  stages: FunnelStage[];
  findings: string[];
  verdict: "광고 쪽" | "상세페이지 · 가게 쪽" | "양쪽 모두" | "뚜렷한 문제 없음" | "판단 불가";
  conclusion: string;
  criteria: string[];
  needed: FunnelNeed[];
}

const T = 15; // 이보다 크게 변하면 '변했다'고 본다 (%)
const num = (c: ReturnType<typeof div>) => (c.ok ? c.value : null);
const ch = (a: ReturnType<typeof D> | null, b: ReturnType<typeof D> | null) => {
  if (a === null || b === null) return null;
  const c = changeRate(b, a);
  return c.ok ? c.value.toDecimalPlaces(1).toNumber() : null;
};

function metrics(p: FunnelPeriod) {
  const sa = p.sa;
  const imp = sa ? D(sa.impressions) : null;
  const clk = sa ? D(sa.clicks) : null;
  const usableSa = sa && imp!.gt(0) ? sa : null;
  const visits = p.store.visits !== null ? D(p.store.visits).div(p.days) : null;
  return {
    impressions: usableSa ? imp!.div(p.days) : null,
    ctr: usableSa ? num(pct(clk!, imp!)) : null,
    cpc: usableSa && clk!.gt(0) ? num(div(usableSa.spend, clk!)) : null,
    adCvr: usableSa && clk!.gt(0) ? num(pct(usableSa.conversions, clk!)) : null,
    roas: usableSa && D(usableSa.spend).gt(0) ? num(pct(usableSa.revenue, usableSa.spend)) : null,
    visits,
    storeCvr: p.store.visits !== null && p.store.payments !== null && D(p.store.visits).gt(0) ? num(pct(p.store.payments, p.store.visits)) : null,
    aov: p.store.gross !== null && p.store.payments !== null && D(p.store.payments).gt(0) ? num(div(p.store.gross, p.store.payments)) : null,
  };
}

export function diagnoseFunnel(pre: FunnelPeriod, post: FunnelPeriod): FunnelResult {
  const a = metrics(pre);
  const b = metrics(post);
  const fmt = (k: FunnelStage["key"], v: ReturnType<typeof D> | null) =>
    v === null ? null : k === "ctr" || k === "adCvr" || k === "storeCvr" ? percent(v.toNumber(), 2) : k === "roas" ? percent(v.toNumber(), 0) : k === "cpc" || k === "aov" ? won(v.toNumber()) : `${Math.round(v.toNumber()).toLocaleString("ko-KR")}회`;
  const def: [FunnelStage["key"], FunnelStage["side"], string, string][] = [
    ["impressions", "광고", "광고 노출 (하루 평균)", "광고가 사람들 화면에 뜬 횟수"],
    ["ctr", "광고", "클릭률 (CTR)", "광고를 본 사람 중 누른 비율 — 광고 문구 · 이미지 · 순위의 매력"],
    ["cpc", "광고", "클릭당 비용 (CPC)", "광고 한 번 눌릴 때 낸 돈 — 경쟁 · 입찰가"],
    ["adCvr", "광고", "광고 전환율", "광고를 누르고 들어온 사람 중 산 비율 — 광고가 '살 사람'을 데려왔는지"],
    ["roas", "광고", "광고수익률 (ROAS)", "광고비 대비 광고로 팔린 금액"],
    ["visits", "가게", "스토어 방문수 (하루 평균)", "가게에 들어온 횟수 (광고 + 검색 + 단골 전체)"],
    ["storeCvr", "가게", "스토어 구매전환율", "가게에 들어온 사람 중 산 비율 — 상세페이지 · 가격 · 리뷰 · 품절 · 배송의 영향"],
    ["aov", "가게", "건당 결제금액", "한 번 살 때 쓴 돈 — 할인 · 옵션 구성"],
  ];
  const stages: FunnelStage[] = def.map(([key, side, label, easy]) => ({
    key,
    side,
    label,
    easy,
    pre: fmt(key, a[key]),
    post: fmt(key, b[key]),
    change: ch(a[key], b[key]),
  }));
  const c = (k: FunnelStage["key"]) => stages.find((s) => s.key === k)!.change;

  const findings: string[] = [];
  let adBad = false;
  let storeBad = false;
  if (c("impressions") !== null && c("impressions")! <= -T) {
    adBad = true;
    findings.push(`광고 노출이 ${percent(c("impressions"), 0, true)} 줄었어요 → 광고가 덜 보였어요 (예산이 일찍 떨어졌거나, 입찰 순위가 밀렸거나, 키워드가 줄었을 수 있어요).`);
  }
  if (c("ctr") !== null && c("ctr")! <= -T) {
    adBad = true;
    findings.push(`클릭률이 ${percent(c("ctr"), 0, true)} 떨어졌어요 → 광고를 보고도 덜 눌러요. 광고 문구 · 이미지 · 노출 순위를 확인할 문제예요 (광고 쪽).`);
  }
  if (c("cpc") !== null && c("cpc")! >= T) findings.push(`클릭당 비용이 ${percent(c("cpc"), 0, true)} 올랐어요 → 같은 돈으로 손님을 덜 데려와요. 시즌 경쟁이 심해졌거나 입찰가를 올렸을 수 있어요 (광고 쪽).`);
  const adCvrDown = c("adCvr") !== null && c("adCvr")! <= -T;
  const storeCvrDown = c("storeCvr") !== null && c("storeCvr")! <= -T;
  if (storeCvrDown) {
    storeBad = true;
    findings.push(`스토어 구매전환율이 ${percent(c("storeCvr"), 0, true)} 떨어졌어요 → 들어온 사람이 덜 사요. 상세페이지 · 가격 · 리뷰 · 품절 · 배송 안내 쪽을 확인할 문제예요 (가게 쪽).`);
  }
  if (adCvrDown && !storeCvrDown && c("storeCvr") !== null) {
    adBad = true;
    findings.push(`광고로 들어온 사람의 구매 비율(${percent(c("adCvr"), 0, true)})은 떨어졌는데, 가게 전체 구매전환율은 크게 안 변했어요 → 상세페이지보다는 광고가 '살 사람'을 덜 데려온 쪽일 가능성이 커요 (키워드 · 타깃 문제, 광고 쪽).`);
  } else if (adCvrDown && storeCvrDown) {
    findings.push("광고 전환율과 가게 전체 구매전환율이 함께 떨어졌어요 → 광고만의 문제가 아니라 상세페이지 · 가격처럼 모든 손님에게 영향을 주는 쪽일 가능성이 커요.");
  } else if (adCvrDown) {
    adBad = true;
    findings.push(`광고 전환율이 ${percent(c("adCvr"), 0, true)} 떨어졌어요. 가게 전체 구매전환율이 없어 광고 탓인지 상세페이지 탓인지는 아직 나눌 수 없어요.`);
  }
  if (c("aov") !== null && c("aov")! <= -T) findings.push(`건당 결제금액이 ${percent(c("aov"), 0, true)} 줄었어요 → 할인이 크거나 싼 옵션 위주로 팔렸어요.`);

  const known = (k: FunnelStage["key"]) => c(k) !== null;
  const canAd = known("ctr") || known("adCvr");
  const canStore = known("storeCvr");
  const verdict: FunnelResult["verdict"] =
    !canAd && !canStore ? "판단 불가" : adBad && storeBad ? "양쪽 모두" : storeBad || (adCvrDown && storeCvrDown) ? "상세페이지 · 가게 쪽" : adBad ? "광고 쪽" : "뚜렷한 문제 없음";

  const needed: FunnelNeed[] = [];
  if (!canStore)
    needed.push({
      what: `두 기간(${pre.start}~${pre.end}, ${post.start}~${post.end})의 날짜별 스토어 방문수(유입수)`,
      why: "구매전환율(산 사람 ÷ 들어온 사람)을 계산해야 상세페이지 · 가게 쪽 문제인지 볼 수 있어요",
      how: "스마트스토어 판매자센터 › 통계에서 날짜별 유입수 표를 엑셀로 내려받아 → 이 사이트 데이터 관리 › 업로드 › 종류 '스마트스토어 일별 매출' → 날짜와 '방문수(유입수)' 칸만 연결해 저장 (결제금액은 비워도 돼요)",
      supported: true,
    });
  if (!canAd)
    needed.push({
      what: "두 기간의 검색광고 노출 · 클릭 · 전환",
      why: "클릭률 · 광고 전환율을 계산해야 광고 쪽 문제인지 볼 수 있어요",
      how: "설정 › 검색광고 API 가 연결돼 있으면 자동으로 들어와요. 연결돼 있는데 없으면 데이터 관리의 수집 작업에 실패가 없는지 확인하세요",
      supported: true,
    });
  needed.push({
    what: "광고로 들어온 방문수와 그 밖의 방문수를 나눈 숫자 (유입 경로별 방문 · 구매)",
    why: "광고 손님과 일반 손님의 구매 비율을 따로 봐야 '광고가 엉뚱한 손님을 데려온 것'과 '상세페이지 문제'를 확실히 나눌 수 있어요",
    how: "스마트스토어 판매자센터 › 통계 › 마케팅 분석 › 유입 경로별 표를 날짜 '일별'로 내려받아 → 데이터 관리 › 업로드 › 종류 '스마트스토어 유입 경로별 (방문 · 구매)'로 저장 → '고객 및 유입' 화면에서 경로별로 비교해요",
    supported: true,
  });
  needed.push({
    what: "상세페이지 체류 시간 · 이탈률",
    why: "들어와서 바로 나가는지 보면 상세페이지 문제를 더 확실히 알 수 있어요",
    how: "네이버가 API 로 주지 않고, 이 사이트도 아직 받지 않아요. 판매자센터 통계 화면에서 직접 보셔야 해요",
    supported: false,
  });

  const conclusion =
    verdict === "판단 불가"
      ? "비교할 단계별 숫자가 없어 광고 쪽인지 가게 쪽인지 판단하지 않았어요. 아래 '필요한 데이터'를 채우면 판단할 수 있어요."
      : verdict === "뚜렷한 문제 없음"
        ? `확인한 단계에서 ${T}% 넘게 나빠진 곳은 없어요.`
        : `${verdict} 문제일 가능성이 커요. ${findings[0]}`;

  return {
    pre,
    post,
    stages,
    findings,
    verdict,
    conclusion,
    criteria: [
      `두 기간을 하루 평균 · 비율로 비교하고, ${T}% 넘게 나빠진 단계만 '문제'로 봐요`,
      "노출 · 클릭률 · 클릭당 비용 · 광고 전환율이 나빠지면 광고 쪽, 스토어 구매전환율이 나빠지면 상세페이지 · 가게 쪽",
      "광고 전환율만 떨어지고 스토어 전체 구매전환율은 그대로면 광고가 '살 사람'을 덜 데려온 것으로 봐요",
      "검색광고 API 의 전환은 '총 전환'(장바구니 등 포함) 기준이라 구매만 센 숫자보다 클 수 있어요",
    ],
    needed,
  };
}
