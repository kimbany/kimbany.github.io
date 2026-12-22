/**
 * 메타 광고 대행사 주간 보고서(엑셀) 검증 — 저장소를 읽지 않는 순수 함수.
 *
 * 보고서의 원본 표(광고관리자 내보내기: 주 시작 · 주 종료 · 캠페인 · spend · purchase · purchase value …)를 읽어
 * 주마다 ① 메타 API 숫자(같은 캠페인) ② 카페24 실제 주문 · 매출 · 방문과 비교한다.
 * 판정은 "확인 필요" · "과장 가능성"까지만 쓰고, 부정이라고 단정하지 않는다.
 */
import * as XLSX from "xlsx";
import { D, type Decimal, div, pct } from "@/lib/calc/decimal";
import { num, percent, rangeLabel, won } from "@/lib/format";
import type { AgencyAsk, CheckItem, ClaimResult, Verdict, VerificationResult, WatchItem } from "./verify";

export interface MetaReportRow {
  start: string;
  end: string;
  objective: string;
  campaign: string;
  product: string;
  spend: Decimal;
  impressions: Decimal;
  clicks: Decimal;
  landing: Decimal | null;
  purchases: Decimal;
  value: Decimal;
}
export interface MetaReport {
  sheet: string;
  rows: MetaReportRow[];
  weeks: { start: string; end: string; label: string }[];
  hasLanding: boolean;
}

const norm = (s: unknown) => String(s ?? "").replace(/\s+/g, "").toLowerCase();
const COLS: Record<string, string[]> = {
  start: ["주시작", "보고시작", "시작일", "reportingstarts", "datestart"],
  end: ["주종료", "보고종료", "종료일", "reportingends", "datestop"],
  week: ["주차"],
  objective: ["캠페인목표", "목표", "objective"],
  campaign: ["캠페인명", "캠페인이름", "campaignname", "캠페인"],
  product: ["품목", "상품"],
  spend: ["spend", "지출금액(krw)", "지출금액", "amountspent(krw)", "광고비"],
  impressions: ["impression", "impressions", "노출"],
  clicks: ["click", "링크클릭", "linkclicks", "clicks"],
  landing: ["랜딩도착", "랜딩페이지조회", "landingpageviews"],
  purchases: ["purchase", "purchases", "구매"],
  value: ["purchasevalue", "구매전환값", "purchasesconversionvalue"],
};

function toIsoDate(v: unknown): string | null {
  // 엑셀 날짜 칸은 일련번호(1900 기준)로 읽어 날짜만 꺼낸다 (Date 로 바꾸면 서버 시간대에 따라 하루가 밀릴 수 있음)
  if (typeof v === "number" && v > 20000 && v < 80000) {
    const d = XLSX.SSF.parse_date_code(v);
    return d ? `${d.y}-${String(d.m).padStart(2, "0")}-${String(d.d).padStart(2, "0")}` : null;
  }
  const m = String(v ?? "").trim().match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  return m ? `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}` : null;
}
const dec = (v: unknown): Decimal | null => {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).replace(/[,₩원\s]/g, "");
  return /^-?\d+(\.\d+)?$/.test(s) ? D(s) : null;
};

/** 엑셀에서 메타 원본 표를 찾는다. 없으면 null (다른 보고서는 기존 검증으로) */
export function parseMetaReport(buf: Buffer): MetaReport | null {
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(buf, { type: "buffer", cellDates: false, cellFormula: false, cellHTML: false });
  } catch {
    return null;
  }
  for (const name of wb.SheetNames) {
    const aoa = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null });
    for (let h = 0; h < Math.min(aoa.length, 15); h++) {
      const head = (aoa[h] ?? []).map(norm);
      const find = (k: string) => {
        // 정확히 같은 이름을 먼저 (purchase 와 purchase value 를 헷갈리지 않게)
        for (const alias of COLS[k]) {
          const i = head.indexOf(alias);
          if (i >= 0) return i;
        }
        return -1;
      };
      const ix = Object.fromEntries(Object.keys(COLS).map((k) => [k, find(k)])) as Record<string, number>;
      if (ix.start < 0 || ix.end < 0 || ix.spend < 0 || ix.purchases < 0 || ix.value < 0) continue;
      const rows: MetaReportRow[] = [];
      for (const r of aoa.slice(h + 1)) {
        const start = toIsoDate(r[ix.start]);
        const end = toIsoDate(r[ix.end]);
        const spend = dec(r[ix.spend]);
        if (!start || !end || spend === null || start > end) continue;
        rows.push({
          start,
          end,
          objective: ix.objective >= 0 ? String(r[ix.objective] ?? "").trim() : "",
          campaign: ix.campaign >= 0 ? String(r[ix.campaign] ?? "").trim() : "",
          product: ix.product >= 0 ? String(r[ix.product] ?? "").trim() : "",
          spend,
          impressions: (ix.impressions >= 0 ? dec(r[ix.impressions]) : null) ?? D(0),
          clicks: (ix.clicks >= 0 ? dec(r[ix.clicks]) : null) ?? D(0),
          landing: ix.landing >= 0 ? dec(r[ix.landing]) : null,
          purchases: dec(r[ix.purchases]) ?? D(0),
          value: dec(r[ix.value]) ?? D(0),
        });
      }
      if (rows.length < 2) continue;
      const weeks = [...new Map(rows.map((r) => [`${r.start}|${r.end}`, { start: r.start, end: r.end, label: rangeLabel(r.start, r.end) }])).values()].sort((a, b) =>
        a.start.localeCompare(b.start),
      );
      return { sheet: name, rows, weeks, hasLanding: ix.landing >= 0 };
    }
  }
  return null;
}

// ───────────────────────── 비교할 실제 데이터 ─────────────────────────

export interface MetaWeekFacts {
  start: string;
  end: string;
  /** 메타 API: 보고서에 나온 캠페인 이름과 같은 캠페인의 합계 (없으면 null = 그 주 API 숫자 없음) */
  api: {
    spend: Decimal;
    purchases: Decimal;
    value: Decimal;
    clicks: Decimal;
    days: number;
    /** 구매 중 클릭 후 7일 · 조회 후 1일 (하루라도 나눠진 숫자가 없으면 null) */
    split?: { clickPurchases: Decimal; clickValue: Decimal; viewPurchases: Decimal; viewValue: Decimal } | null;
  } | null;
  /** 메타 API: 보고서에 없는 캠페인 (대행 외로 뺀 것 등) */
  otherCampaigns: { name: string; spend: Decimal; purchases: Decimal; value: Decimal }[];
  /** 카페24 실제 (그 주 모든 날 숫자가 있을 때만) */
  store: { grossSales: Decimal | null; paidOrders: Decimal | null; visits: Decimal | null };
}
export interface MetaFacts {
  brandName: string;
  weeks: MetaWeekFacts[];
  /** 메타 API 숫자가 있는 첫날 (그 전 주는 비교 불가) */
  apiFirstDay: string | null;
}

// ───────────────────────── 검증 ─────────────────────────

const sum = (rows: MetaReportRow[], k: "spend" | "purchases" | "value" | "clicks" | "impressions") => rows.reduce((a, r) => a.plus(r[k]), D(0));
const sumLanding = (rows: MetaReportRow[]) => (rows.every((r) => r.landing !== null) ? rows.reduce((a, r) => a.plus(r.landing!), D(0)) : null);
const roasText = (value: Decimal, spend: Decimal) => {
  const c = pct(value, spend);
  return c.ok ? percent(c.value, 0) : "계산 불가";
};
const close = (a: Decimal, b: Decimal, rel: number, abs = 0) => a.minus(b).abs().lte(Decimal_max(b.abs().times(rel), D(abs)));
function Decimal_max(a: Decimal, b: Decimal) {
  return a.gt(b) ? a : b;
}
const isConversion = (r: MetaReportRow) => !/트래픽|traffic|도달|인지|awareness|reach/i.test(r.objective);

export interface MetaAttributionRow {
  label: string;
  spend: string;
  clickPurchases: string;
  clickValue: string;
  viewPurchases: string;
  viewValue: string;
}
/** 화면 표용 (주마다 · 합계). 저장할 때 문자열로 */
export interface MetaAttribution {
  weeks: MetaAttributionRow[];
  total: MetaAttributionRow;
}

export function verifyMetaReport(rep: MetaReport, facts: MetaFacts): VerificationResult & { attribution: MetaAttribution | null } {
  const claims: ClaimResult[] = [];
  const checks: CheckItem[] = [];
  const mustWatch: WatchItem[] = [];
  const asks: AgencyAsk[] = [];
  const omitted: string[] = [];
  const reportCampaigns = [...new Set(rep.rows.map((r) => r.campaign).filter(Boolean))];

  // ① 주마다: 보고서 숫자 vs 메타 API (같은 캠페인)
  let apiWeeks = 0;
  let spendMismatch = 0;
  let purchaseDiff = 0;
  for (const w of rep.weeks) {
    const rows = rep.rows.filter((r) => r.start === w.start && r.end === w.end);
    const f = facts.weeks.find((x) => x.start === w.start && x.end === w.end);
    const spend = sum(rows, "spend");
    const purchases = sum(rows, "purchases");
    const value = sum(rows, "value");
    const says = `광고비 ${won(spend)} · 구매 ${num(purchases)}건 · 구매 전환값 ${won(value)} (ROAS ${roasText(value, spend)})`;
    const checked = `${w.label} 보고서 원본 표(${rep.sheet}) 합계와, 메타 API 로 받은 같은 캠페인(${reportCampaigns.join(", ") || "이름 없음"})의 같은 날짜 합계`;
    const criterion = "광고비 차이가 3% 이내면 '데이터 일치', 넘으면 '계산 오류'. 구매 · 전환값은 메타 안에서도 세는 기준(기여 기간 · 구매 종류)에 따라 달라질 수 있어 5%가 넘으면 '집계 기준 차이'.";
    if (!f?.api) {
      claims.push({
        claimId: `w-${w.start}`,
        sentence: `${w.label}: ${says}`,
        verdict: "UNVERIFIABLE",
        agencySays: says,
        actual: [facts.apiFirstDay ? `메타 API 숫자는 ${facts.apiFirstDay} 부터 있어요.` : "메타 API 숫자가 아직 없어요."],
        easy: "이 주는 사이트에 메타 숫자가 없어 대조하지 못했어요. 메타 연결 뒤 처음 수집할 때 지난 60일을 채우니, 잠시 뒤 다시 검증해 보세요.",
        checked,
        criterion,
      });
      continue;
    }
    apiWeeks++;
    const a = f.api;
    const spendOk = close(spend, a.spend, 0.03, 100);
    const buyOk = close(purchases, a.purchases, 0.05, 1) && close(value, a.value, 0.05, 1000);
    if (!spendOk) spendMismatch++;
    if (!buyOk) purchaseDiff++;
    const verdict: Verdict = !spendOk ? "CALC_ERROR" : buyOk ? "MATCH" : "BASIS_DIFF";
    claims.push({
      claimId: `w-${w.start}`,
      sentence: `${w.label}: ${says}`,
      verdict,
      agencySays: says,
      actual: [
        `메타 API (같은 캠페인): 광고비 ${won(a.spend)} · 구매 ${num(a.purchases)}건 · 전환값 ${won(a.value)}${a.days < 7 ? ` (API 숫자 ${a.days}일치)` : ""}`,
        ...(spendOk ? [] : [`광고비 차이 ${won(spend.minus(a.spend), { sign: true })}`]),
        ...(f.otherCampaigns.length ? [`보고서에 없는 캠페인 광고비 ${won(f.otherCampaigns.reduce((x, c) => x.plus(c.spend), D(0)))} (${f.otherCampaigns.map((c) => c.name).join(", ")})`] : []),
      ],
      easy: !spendOk
        ? "보고서의 광고비가 메타에서 직접 받은 숫자와 달라요. 기간이나 캠페인 범위가 다른지 대행사에 확인해 보세요."
        : buyOk
          ? "보고서 숫자가 메타에서 직접 받은 숫자와 같아요."
          : "광고비는 같은데 구매 수 · 전환값이 달라요. 메타 안에서 '구매'를 세는 기준(며칠 안의 구매까지 셀지, 광고를 보기만 한 사람도 셀지)이 달라서일 수 있어요.",
      checked,
      criterion,
    });
  }

  // ② 메타가 센 구매 · 방문 vs 카페24 실제 (주마다)
  const ratioRows: { w: string; metaBuy: Decimal; orders: Decimal; metaValue: Decimal; sales: Decimal | null }[] = [];
  const visitRows: { w: string; landing: Decimal; visits: Decimal }[] = [];
  for (const w of rep.weeks) {
    const rows = rep.rows.filter((r) => r.start === w.start && r.end === w.end);
    const f = facts.weeks.find((x) => x.start === w.start && x.end === w.end);
    if (f?.store.paidOrders) ratioRows.push({ w: w.label, metaBuy: sum(rows, "purchases"), orders: f.store.paidOrders, metaValue: sum(rows, "value"), sales: f.store.grossSales });
    const landing = sumLanding(rows);
    if (landing && f?.store.visits) visitRows.push({ w: w.label, landing, visits: f.store.visits });
  }
  if (ratioRows.length) {
    const share = ratioRows.map((r) => ({ ...r, c: div(r.metaBuy, r.orders) }));
    const high = share.filter((r) => r.c.ok && r.c.value.gte(0.7));
    const over = share.filter((r) => r.c.ok && r.c.value.gt(1));
    checks.push({
      key: "meta-vs-orders",
      label: "메타가 센 구매 vs 자사몰 실제 결제 주문",
      verdict: over.length ? "EXAGGERATED" : high.length ? "NEEDS_CHECK" : "WELL_SUPPORTED",
      easy: over.length
        ? "메타가 '광고 덕분에 생긴 구매'라고 센 수가 그 주 자사몰 전체 결제 주문보다 많은 주가 있어요. 같은 주문을 여러 번 셌거나, 결제가 안 된 주문(무통장 입금 전 등)까지 셌거나, 광고를 보기만 한 사람의 구매까지 넣었을 수 있어요."
        : high.length
          ? "메타가 센 구매가 자사몰 전체 결제 주문의 70% 이상인 주가 있어요. 검색 · 재방문 · 지인 추천으로 산 사람까지 메타 덕분으로 셌을 수 있어 확인이 필요해요."
          : "메타가 센 구매가 자사몰 전체 주문 중 일부라 무리 없는 수준이에요.",
      evidence: share.map((r) => `${r.w}: 메타 구매 ${num(r.metaBuy)}건 / 실제 결제 주문 ${num(r.orders)}건 (${r.c.ok ? percent(r.c.value.times(100), 0) : "계산 불가"})${r.sales ? ` · 메타 전환값 ${won(r.metaValue)} / 실제 매출 ${won(r.sales)}` : ""}`),
      criterion: "같은 주 카페24 결제 주문(결제일 기준, 결제 완료만) 대비 메타 구매 수. 100% 초과면 '과장 가능성', 70% 이상이면 '추가 확인 필요'.",
    });
    if (high.length)
      asks.push(
        { kind: "question", text: "메타 '구매'는 어떤 기준으로 셌나요? (클릭 후 며칠 · 조회 후 1일 포함 여부, 무통장 입금 주문 완료 화면에서도 구매가 잡히는지)", why: "메타가 센 구매가 자사몰 전체 결제 주문과 거의 같거나 많아서요." },
        { kind: "request", text: "메타 광고에 UTM 을 붙여 카페24 '광고 매체별 매출'에서 메타로 들어와 산 주문 수를 같이 보여 주세요.", why: "메타 화면 숫자가 아니라 자사몰 기준으로 광고 효과를 확인하려고요." },
      );
  } else {
    omitted.push("자사몰(카페24) 결제 주문 숫자가 보고서 기간에 없어, 메타가 센 구매를 실제 주문과 대조하지 못했어요.");
  }
  if (visitRows.length) {
    const share = visitRows.map((r) => ({ ...r, c: div(r.landing, r.visits) }));
    const high = share.filter((r) => r.c.ok && r.c.value.gte(0.8));
    checks.push({
      key: "landing-vs-visits",
      label: "메타 '랜딩 도착' vs 자사몰 실제 방문",
      verdict: high.length ? "NEEDS_CHECK" : "WELL_SUPPORTED",
      easy: high.length
        ? "메타가 '광고를 눌러 자사몰에 도착했다'고 센 수가 그 주 자사몰 전체 방문과 거의 같거나 더 많아요. 그러면 다른 경로(검색 · 직접 방문 · 인스타 프로필 링크)로 온 사람이 거의 없다는 뜻이라 확인이 필요해요. 메타와 카페24가 '방문'을 세는 방법이 달라서일 수도 있어요."
        : "메타가 보낸 방문이 자사몰 전체 방문 중 일부예요.",
      evidence: share.map((r) => `${r.w}: 메타 랜딩 도착 ${num(r.landing)} / 카페24 방문 ${num(r.visits)} (${r.c.ok ? percent(r.c.value.times(100), 0) : "계산 불가"})`),
      criterion: "같은 주 카페24 애널리틱스 방문(60분 기준) 대비 메타 랜딩 도착 수. 80% 이상이면 '추가 확인 필요'.",
    });
  }

  // ③ 전체 기간: 메타 기준으로도 광고비 > 광고 매출인지, 목표별 · 품목별
  const all = rep.rows;
  const totalSpend = sum(all, "spend");
  const totalValue = sum(all, "value");
  const conv = all.filter(isConversion);
  const traffic = all.filter((r) => !isConversion(r));
  const roasAll = pct(totalValue, totalSpend);
  if (roasAll.ok && roasAll.value.lt(100)) {
    mustWatch.push({
      title: `메타 자체 계산으로도 광고비가 광고 매출보다 많아요 (ROAS ${percent(roasAll.value, 0)})`,
      easy: `보고서 전체 광고비 ${won(totalSpend)} 중 메타가 '광고 덕분'이라고 센 매출은 ${won(totalValue)}예요. 메타는 보통 실제보다 넉넉하게 세는데도 100%가 안 돼요. 상품 원가 · 배송비까지 빼면 손해가 더 커요.`,
      evidence: [`전환 캠페인: 광고비 ${won(sum(conv, "spend"))} · 전환값 ${won(sum(conv, "value"))} (ROAS ${roasText(sum(conv, "value"), sum(conv, "spend"))})`, ...(traffic.length ? [`트래픽 캠페인: 광고비 ${won(sum(traffic, "spend"))} · 구매 ${num(sum(traffic, "purchases"))}건 · 전환값 ${won(sum(traffic, "value"))}`] : [])],
      impactWon: totalSpend.minus(totalValue).toNumber(),
      impactLabel: `메타 기준 부족분 ${won(totalSpend.minus(totalValue))}`,
    });
  }
  if (traffic.length) {
    const tSpend = sum(traffic, "spend");
    const tBuy = sum(traffic, "purchases");
    const landing = sumLanding(traffic);
    mustWatch.push({
      title: `트래픽 캠페인 ${won(tSpend)}: 방문은 늘렸지만 구매는 ${num(tBuy)}건`,
      easy: "트래픽 캠페인은 '방문'을 늘리는 게 목표라 구매로 평가하지 않는다고 적혀 있어요. 하지만 결국 매출로 이어져야 하니, 언제까지 · 어떤 기준(재방문 · 장바구니 · 이후 구매)으로 계속할지 정해 두는 게 좋아요.",
      evidence: [`광고비 ${won(tSpend)} · 클릭 ${num(sum(traffic, "clicks"))}${landing ? ` · 랜딩 도착 ${num(landing)}` : ""} · 구매 ${num(tBuy)}건 · 전환값 ${won(sum(traffic, "value"))}`],
      impactWon: tSpend.toNumber(),
    });
    asks.push({ kind: "question", text: "트래픽 캠페인을 계속할지 판단하는 기준(목표 숫자와 기한)이 있나요?", why: `지금까지 ${won(tSpend)}를 썼고 구매는 ${num(tBuy)}건이라서요.` });
  }
  const products = [...new Set(conv.map((r) => r.product).filter(Boolean))];
  if (products.length > 1) {
    const list = products
      .map((p) => {
        const rs = conv.filter((r) => r.product === p);
        return { p, spend: sum(rs, "spend"), value: sum(rs, "value"), buy: sum(rs, "purchases") };
      })
      .sort((a, b) => b.spend.comparedTo(a.spend));
    checks.push({
      key: "products",
      label: "품목별 (전환 캠페인, 메타 기준)",
      verdict: "NEEDS_CHECK",
      easy: "메타 기준 ROAS 가 100%를 넘는 품목에 예산을 모으는 판단이 맞는지 보세요. 숫자는 메타가 센 것이라 실제보다 좋게 나올 수 있어요.",
      evidence: list.map((x) => `${x.p}: 광고비 ${won(x.spend)} · 구매 ${num(x.buy)}건 · 전환값 ${won(x.value)} (ROAS ${roasText(x.value, x.spend)})`),
      criterion: "보고서 원본 표의 품목 칸으로 묶어 메타 전환값 ÷ 광고비.",
    });
  }

  // ③-2 클릭해서 산 것 vs 보기만 하고 산 것 (메타 API)
  const splitWeeks = rep.weeks
    .map((w) => ({ w, f: facts.weeks.find((x) => x.start === w.start && x.end === w.end)?.api }))
    .filter((x): x is { w: (typeof rep.weeks)[number]; f: NonNullable<MetaWeekFacts["api"]> & { split: NonNullable<NonNullable<MetaWeekFacts["api"]>["split"]> } } => !!x.f?.split);
  const attribution: MetaAttribution | null = splitWeeks.length
    ? (() => {
        const t = splitWeeks.reduce(
          (a, { f }) => ({
            spend: a.spend.plus(f.spend),
            cp: a.cp.plus(f.split.clickPurchases),
            cv: a.cv.plus(f.split.clickValue),
            vp: a.vp.plus(f.split.viewPurchases),
            vv: a.vv.plus(f.split.viewValue),
          }),
          { spend: D(0), cp: D(0), cv: D(0), vp: D(0), vv: D(0) },
        );
        return {
          weeks: splitWeeks.map(({ w, f }) => ({
            label: w.label,
            spend: f.spend.toString(),
            clickPurchases: f.split.clickPurchases.toString(),
            clickValue: f.split.clickValue.toString(),
            viewPurchases: f.split.viewPurchases.toString(),
            viewValue: f.split.viewValue.toString(),
          })),
          total: { label: "합계", spend: t.spend.toString(), clickPurchases: t.cp.toString(), clickValue: t.cv.toString(), viewPurchases: t.vp.toString(), viewValue: t.vv.toString() },
        };
      })()
    : null;
  if (attribution) {
    const t = attribution.total;
    const all = D(t.clickPurchases).plus(t.viewPurchases);
    const viewShare = div(D(t.viewPurchases), all);
    const viewHigh = viewShare.ok && viewShare.value.gte(0.3);
    checks.push({
      key: "click-vs-view",
      label: "클릭해서 산 것 vs 보기만 하고 산 것",
      verdict: viewHigh ? "NEEDS_CHECK" : "WELL_SUPPORTED",
      easy: viewHigh
        ? `메타 구매 중 ${percent(viewShare.ok ? viewShare.value.times(100) : 0, 0)}가 광고를 누르지 않고 보기만 한 사람의 구매예요. 이 사람들은 광고가 아니어도 샀을 수 있어서, 광고 효과는 '클릭해서 산 것' 기준으로 보는 게 안전해요.`
        : "메타 구매 대부분이 광고를 눌러서 들어와 산 구매예요.",
      evidence: [
        ...attribution.weeks.map(
          (w) =>
            `${w.label}: 클릭 구매 ${num(w.clickPurchases)}건 · ${won(w.clickValue)} / 보기만 한 구매 ${num(w.viewPurchases)}건 · ${won(w.viewValue)} → 클릭만 치면 ROAS ${roasText(D(w.clickValue), D(w.spend))}`,
        ),
        `합계: 클릭 ${num(t.clickPurchases)}건 · 보기만 ${num(t.viewPurchases)}건 → 클릭만 치면 ROAS ${roasText(D(t.clickValue), D(t.spend))} (모두 치면 ${roasText(D(t.clickValue).plus(t.viewValue), D(t.spend))})`,
      ],
      criterion: "메타 API 의 보고서와 같은 캠페인. '클릭' = 광고를 누르고 7일 안에 산 것, '보기만' = 누르지 않고 광고를 본 뒤 1일 안에 산 것. 보기만 한 구매가 30% 이상이면 '추가 확인 필요'.",
    });
    if (viewHigh)
      asks.push({ kind: "request", text: "보고서에 구매 · ROAS 를 '클릭 후 7일'만 따로 한 줄 더 적어 주세요.", why: "메타 구매 중 보기만 하고 산 구매가 많아서요." });
  }

  // ④ 보고서에 없는 캠페인
  const others = new Map<string, Decimal>();
  for (const w of facts.weeks) for (const c of w.otherCampaigns) others.set(c.name, (others.get(c.name) ?? D(0)).plus(c.spend));
  if ([...others.values()].some((v) => v.gt(0))) {
    checks.push({
      key: "other-campaigns",
      label: "같은 광고 계정의 보고서 밖 캠페인",
      verdict: "NEEDS_CHECK",
      easy: "보고서에 넣지 않은 캠페인에도 광고비가 나갔어요. 누가 운영하는지, 메타 구매가 두 캠페인에 겹쳐 세지지 않는지 확인해 보세요.",
      evidence: [...others].filter(([, v]) => v.gt(0)).map(([n, v]) => `${n}: 광고비 ${won(v)} (보고서 기간)`),
      criterion: "메타 API 의 같은 광고 계정 캠페인 중 보고서 원본 표에 이름이 없는 것.",
    });
    asks.push({ kind: "question", text: "보고서에서 뺀 캠페인은 누가 운영하나요? 그 캠페인과 구매가 겹쳐 세지지 않나요?", why: "같은 광고 계정에서 보고서 밖 캠페인에도 광고비가 나갔어요." });
  }

  const basis = [
    `대행사 보고서: '${rep.sheet}' 시트 원본 표 ${rep.rows.length}줄 (${rep.weeks.map((w) => w.label).join(", ")})`,
    "메타 API: 광고 계정의 캠페인별 하루 숫자 (구매 = omni_purchase 우선, 클릭 = 링크 클릭). 메타 숫자는 28일 동안 조금씩 바뀔 수 있어요.",
    "카페24: 결제일 기준 결제 완료 주문 · 결제금액, 애널리틱스 방문(60분 기준). 적립금 사용분은 결제금액에서 빠져요.",
  ];
  if (!apiWeeks) omitted.push("메타 API 숫자가 보고서 기간에 없어 광고비 · 구매를 대조하지 못했어요.");

  const bad = claims.filter((c) => c.verdict === "CALC_ERROR").length;
  const headline = !apiWeeks
    ? "메타 숫자가 아직 없어 보고서 숫자를 직접 대조하지 못했어요. 자사몰 실제 숫자와 비교한 결과만 보여 드려요."
    : bad
      ? `${bad}개 주의 광고비가 메타 숫자와 달라요. 확인이 필요해요.`
      : purchaseDiff
        ? "광고비는 메타 숫자와 같아요. 구매 · 전환값은 세는 기준 차이가 있어요."
        : "보고서 숫자는 메타 숫자와 같아요. 다만 '메타가 센 성과'가 실제 자사몰 숫자와 맞는지는 아래를 보세요.";
  const summaryEasy = [
    apiWeeks ? `광고비: ${apiWeeks}개 주 중 ${apiWeeks - spendMismatch}개 주가 메타 숫자와 같아요.` : "광고비: 대조할 메타 숫자가 아직 없어요.",
    roasAll.ok ? `보고서 전체 광고비 ${won(totalSpend)}, 메타가 센 광고 매출 ${won(totalValue)} (ROAS ${percent(roasAll.value, 0)}).` : "",
    ...checks.filter((c) => c.verdict === "EXAGGERATED" || c.verdict === "NEEDS_CHECK").slice(0, 2).map((c) => `${c.label}: ${c.easy.split(".")[0]}.`),
  ].filter(Boolean);

  if (attribution) {
    const t = attribution.total;
    summaryEasy.splice(2, 0, `메타 구매 중 광고를 눌러서 산 것 ${num(t.clickPurchases)}건, 보기만 하고 산 것 ${num(t.viewPurchases)}건 → 클릭만 치면 ROAS ${roasText(D(t.clickValue), D(t.spend))}.`);
  } else if (apiWeeks) {
    omitted.push("'클릭해서 산 것 · 보기만 하고 산 것'을 나눈 메타 숫자가 아직 없어요. 다음 수집(매시 7분) 뒤 다시 검증하면 나와요.");
  }
  return { attribution, headline, summaryEasy, claims, checks, mustWatch: mustWatch.sort((a, b) => b.impactWon - a.impactWon), omittedNegatives: omitted, asks, basis, provider: "rules" };
}
