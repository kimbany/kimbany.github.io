/**
 * 유입 경로별 비교: 어디서 들어온 손님이 얼마나 사는지 두 기간을 비교하고, 문제일 수 있는 곳을 찾는다.
 * 숫자는 업로드한 스마트스토어 통계 값만 쓴다. 기간 합계를 날짜별로 나누지 않는다.
 * 결론은 단정하지 않고 '확인 필요'로 쓴다 (경로별 숫자만으로는 원인을 확정할 수 없음).
 */
import { type Calc, D, type Decimal, changeRate, div, pct } from "../calc/decimal";
import { addDays, daysBetween } from "../data/period";
import { num as fmtNum, percent, won } from "../format";

export type Basis = "SESSION" | "CUSTOMER";
export const BASIS_LABEL: Record<Basis, { visits: string; payments: string }> = {
  SESSION: { visits: "방문수", payments: "결제건수" },
  CUSTOMER: { visits: "방문 고객수", payments: "결제 고객수" },
};

export interface ChannelStatRow {
  periodStart: string;
  periodEnd: string;
  basis: string;
  path1: string;
  path2: string;
  path3: string;
  visits: number;
  payments: number | null;
  sales: string | null;
}

export interface ChannelTotals {
  key: string;
  label: string;
  /** 네이버 광고 경로 (경로 이름에 '광고') */
  paid: boolean;
  /** 광고일 수도 있는 외부 주소 (criteo · facebook 등). 광고인지 게시물 공유인지는 경로만으로 알 수 없다 */
  maybePaid: boolean;
  /** 경로 주소로 알아본 외부 광고 회사 (meta · criteo …). 없으면 null */
  network: string | null;
  visits: number;
  /** 결제 칸이 없는 파일이면 null */
  payments: number | null;
  sales: Decimal | null;
}

export type ResolvedPeriod =
  | { ok: true; start: string; end: string; basis: Basis; source: "range" | "daily"; total: ChannelTotals; channels: ChannelTotals[] }
  | { ok: false; start: string; end: string; basis: Basis; missingDays: string[]; hasAny: boolean };

const TOTAL = "전체";
const isTotal = (r: ChannelStatRow) => r.path1 === TOTAL && r.path2 === TOTAL && r.path3 === TOTAL;
const clean = (s: string) => (s === "-" || s === TOTAL || !s.trim() ? null : s.trim());
export const channelLabel = (r: Pick<ChannelStatRow, "path1" | "path2" | "path3">) =>
  [r.path1, r.path2, r.path3].map(clean).filter(Boolean).join(" › ") || "(이름 없음)";
/** 네이버 밖 광고 회사. 경로 주소로 알아보고, 브랜드 설정(이 브랜드가 하는 외부 광고)과 맞춰 본다 */
export const AD_NETWORKS = [
  { key: "meta", label: "메타 (페이스북 · 인스타그램)", re: /facebook|instagram|\bmeta\b|threads\.net/i },
  { key: "criteo", label: "크리테오", re: /criteo/i },
  { key: "google", label: "구글 · 유튜브", re: /google|doubleclick|youtube/i },
  { key: "kakao", label: "카카오 (모먼트 · 애드핏)", re: /kakaomoment|adfit/i },
  { key: "tiktok", label: "틱톡", re: /tiktok/i },
] as const;
export const AD_NETWORK_KEYS: string[] = AD_NETWORKS.map((x) => x.key);
const OTHER_AD_HOST = /(^|\.)ads?\.|adcr|linkprice|mobon|adpnut/i;
export function adNetwork(r: Pick<ChannelStatRow, "path1" | "path2" | "path3">): string | null {
  const hosts = `${r.path2} ${r.path3}`;
  return AD_NETWORKS.find((x) => x.re.test(hosts))?.key ?? (OTHER_AD_HOST.test(hosts) ? "other" : null);
}
export const networkLabel = (k: string | null) => AD_NETWORKS.find((x) => x.key === k)?.label ?? "광고 회사";
/** "네이버 광고"는 광고, "네이버 광고 외 마케팅채널"(톡톡 등)은 광고가 아님 */
export const isPaid = (r: Pick<ChannelStatRow, "path1" | "path2" | "path3">) => r.path1.includes("광고") && !/광고\s*외/.test(r.path1);
export const isMaybePaid = (r: Pick<ChannelStatRow, "path1" | "path2" | "path3">) => !isPaid(r) && adNetwork(r) !== null;

function sumRows(rows: ChannelStatRow[]): Map<string, ChannelTotals> {
  const m = new Map<string, ChannelTotals>();
  for (const r of rows) {
    const key = isTotal(r) ? TOTAL : `${r.path1}|${r.path2}|${r.path3}`;
    const c = m.get(key) ?? { key, label: isTotal(r) ? "전체" : channelLabel(r), paid: !isTotal(r) && isPaid(r), maybePaid: !isTotal(r) && isMaybePaid(r), network: isTotal(r) || isPaid(r) ? null : adNetwork(r), visits: 0, payments: 0, sales: D(0) };
    c.visits += r.visits;
    c.payments = c.payments === null || r.payments === null ? null : c.payments + r.payments;
    c.sales = c.sales === null || r.sales === null ? null : c.sales.plus(D(r.sales));
    m.set(key, c);
  }
  return m;
}

function days(start: string, end: string) {
  const out: string[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * 한 기간의 경로별 합계를 찾는다.
 * 1) 그 기간과 똑같은 기간 합계 줄이 있으면 그대로 쓴다.
 * 2) 아니면 하루 줄을 더한다 — 기간 안 모든 날의 '전체' 줄이 있을 때만 (빠진 날이 있으면 계산하지 않음).
 */
export function resolvePeriod(rows: ChannelStatRow[], range: { start: string; end: string }, basis: Basis): ResolvedPeriod {
  const mine = rows.filter((r) => r.basis === basis);
  const pack = (source: "range" | "daily", picked: ChannelStatRow[]): ResolvedPeriod => {
    const m = sumRows(picked);
    const total = m.get(TOTAL)!;
    m.delete(TOTAL);
    return { ok: true, start: range.start, end: range.end, basis, source, total, channels: [...m.values()].sort((a, b) => b.visits - a.visits) };
  };
  const exact = mine.filter((r) => r.periodStart === range.start && r.periodEnd === range.end);
  const single = range.start === range.end;
  // 경로별 줄까지 있는 기간 합계 줄이면 그대로 쓴다 (일별 파일 맨 위의 '전체' 한 줄짜리 합계는 경로가 없어 일별 합을 쓴다)
  if (exact.some(isTotal) && (single || exact.some((r) => !isTotal(r)))) return pack(single ? "daily" : "range", exact);

  const daily = mine.filter((r) => r.periodStart === r.periodEnd && r.periodStart >= range.start && r.periodStart <= range.end);
  const covered = new Set(daily.filter(isTotal).map((r) => r.periodStart));
  const missingDays = days(range.start, range.end).filter((d) => !covered.has(d));
  if (!missingDays.length) return pack("daily", daily);
  if (exact.some(isTotal)) return pack("range", exact);
  return { ok: false, start: range.start, end: range.end, basis, missingDays, hasAny: mine.length > 0 };
}

// ───────────── 비교 · 진단 ─────────────

export interface ChannelMetrics {
  visits: number;
  payments: number | null;
  sales: number | null;
  cvr: number | null;
  aov: number | null;
  visitShare: number | null;
  salesShare: number | null;
}

export interface ChannelCompareRow {
  key: string;
  label: string;
  paid: boolean;
  maybePaid: boolean;
  /** 브랜드 설정상 다른 대행사가 하는 외부 광고 (예: 메타) */
  external: boolean;
  /** 브랜드가 하지 않는 광고 회사 주소 → 게시물 · 링크 공유로 들어온 손님 */
  notAd: boolean;
  network: string | null;
  cur: ChannelMetrics | null;
  prev: ChannelMetrics | null;
  visitsChange: number | null;
  /** 구매전환율 차이 (%p) */
  cvrDiff: number | null;
}

export interface ChannelFinding {
  level: "bad" | "warn" | "good" | "info";
  title: string;
  checked: string;
  criterion: string;
  conclusion: string;
}

export interface ChannelAdCheck {
  label: string;
  clicks: number;
  visits: number;
}

export interface ChannelAnalysis {
  rows: ChannelCompareRow[];
  total: ChannelCompareRow;
  findings: ChannelFinding[];
  /** 한 줄 요약 */
  summary: string;
  criteria: string[];
}

/** 판단에 필요한 최소 방문수. 이보다 적으면 구매전환율이 우연히 크게 흔들려서 판단하지 않는다 */
export const MIN_VISITS = 30;
/** 이보다 크게 변하면 '변했다'고 본다 (%) */
export const CHANGE = 15;
/** 구매전환율 변화를 볼 때, 두 기간 중 한쪽이라도 결제가 이 수 이상이어야 한다 (1~2건 차이로 크게 흔들리지 않게) */
export const MIN_PAYMENTS = 5;
/** 전체 방문의 이 비율(%) 이상이면 '큰 경로' */
export const BIG_SHARE = 10;

const n = (c: Calc, dp = 2) => (c.ok ? c.value.toDecimalPlaces(dp).toNumber() : null);

function metrics(c: ChannelTotals, total: ChannelTotals): ChannelMetrics {
  return {
    visits: c.visits,
    payments: c.payments,
    sales: c.sales ? c.sales.toNumber() : null,
    cvr: c.payments === null ? null : n(pct(c.payments, c.visits)),
    aov: c.payments === null || c.sales === null ? null : n(div(c.sales, c.payments), 0),
    visitShare: n(pct(c.visits, total.visits), 1),
    salesShare: c.sales === null || total.sales === null ? null : n(pct(c.sales, total.sales), 1),
  };
}

/** 브랜드 설정으로 외부 주소가 광고인지 아닌지 정한다 */
function classify(b: ChannelTotals, ext: string[] | null) {
  const base = { network: b.network, external: false, notAd: false, paid: b.paid, maybePaid: b.maybePaid };
  if (!b.network || ext === null || b.network === "other") return base;
  return ext.includes(b.network) ? { ...base, paid: true, maybePaid: false, external: true } : { ...base, maybePaid: false, notAd: true };
}

const MAYBE_AD = " 이곳에 광고를 하고 있다면 그 광고 설정도 확인해 보세요.";
const pc = (v: number | null) => (v === null ? "계산 불가" : percent(v, 1));
const wn = (v: number | null) => (v === null ? "계산 불가" : won(v));

/**
 * externalAds: 이 브랜드가 네이버 밖에서 하는 광고 (설정 › 브랜드). null 이면 아직 모름 → 외부 주소는 '광고일 수 있음'.
 */
export function analyzeChannels(
  cur: Extract<ResolvedPeriod, { ok: true }>,
  prev: Extract<ResolvedPeriod, { ok: true }> | null,
  ads: ChannelAdCheck[] = [],
  opts: { externalAds?: string[] | null } = {},
): ChannelAnalysis {
  const ext = opts.externalAds ?? null;
  const L = BASIS_LABEL[cur.basis];
  const prevMap = new Map(prev?.channels.map((c) => [c.key, c]) ?? []);
  const keys = [...new Set([...cur.channels.map((c) => c.key), ...(prev?.channels.map((c) => c.key) ?? [])])];
  const row = (c: ChannelTotals | undefined, p: ChannelTotals | undefined, base: ChannelTotals): ChannelCompareRow => {
    const cm = c ? metrics(c, cur.total) : null;
    const pm = p && prev ? metrics(p, prev.total) : null;
    return {
      key: base.key,
      label: base.label,
      ...classify(base, ext),
      cur: cm,
      prev: pm,
      visitsChange: cm && pm ? n(changeRate(cm.visits, pm.visits), 1) : null,
      cvrDiff: cm?.cvr != null && pm?.cvr != null ? D(cm.cvr).minus(pm.cvr).toDecimalPlaces(2).toNumber() : null,
    };
  };
  const rows = keys
    .map((k) => {
      const c = cur.channels.find((x) => x.key === k);
      const p = prevMap.get(k);
      return row(c, p, (c ?? p)!);
    })
    .sort((a, b) => (b.cur?.visits ?? 0) - (a.cur?.visits ?? 0) || (b.prev?.visits ?? 0) - (a.prev?.visits ?? 0));
  const total = row(cur.total, prev?.total, cur.total);
  const tc = total.cur!;
  const findings: ChannelFinding[] = [];
  const period = (p: { start: string; end: string }) => (p.start === p.end ? p.start : `${p.start} ~ ${p.end}`);
  const curP = period(cur);
  const prevP = prev ? period(prev) : "";

  // 1) 전체 구매전환율 변화와, 그 변화가 모든 경로에서 같이 일어났는지
  const big = rows.filter(
    (r) =>
      r.cur && r.prev && r.cur.visits >= MIN_VISITS && r.prev.visits >= MIN_VISITS && r.cur.cvr !== null && r.prev.cvr !== null &&
      Math.max(r.cur.payments ?? 0, r.prev.payments ?? 0) >= MIN_PAYMENTS,
  );
  const relChange = (r: ChannelCompareRow) => n(changeRate(r.cur!.cvr!, r.prev!.cvr!), 1);
  if (prev && tc.cvr !== null && total.prev?.cvr != null) {
    const totalRel = n(changeRate(tc.cvr, total.prev.cvr), 1);
    const fell = big.filter((r) => (relChange(r) ?? 0) <= -CHANGE);
    const rose = big.filter((r) => (relChange(r) ?? 0) >= CHANGE);
    const checked = `전체 구매전환율 ${prevP} ${pc(total.prev.cvr)} → ${curP} ${pc(tc.cvr)}. 방문 ${MIN_VISITS}번 · 결제 ${MIN_PAYMENTS}건 이상인 경로 ${big.length}곳 중 ${CHANGE}% 넘게 떨어진 곳 ${fell.length}곳, 오른 곳 ${rose.length}곳`;
    const criterion = `구매전환율이 ${CHANGE}% 넘게 떨어진 경로가 대부분(3곳 중 2곳 이상)이면 '가게 쪽(상세페이지 · 가격 · 품절 · 배송 안내 등)', 일부 경로만 떨어졌으면 '그 경로로 들어온 손님 쪽' 문제로 봐요`;
    if (totalRel !== null && totalRel <= -CHANGE) {
      if (big.length >= 2 && fell.length * 3 >= big.length * 2)
        findings.push({ level: "bad", title: "모든 경로에서 구매전환율이 같이 떨어졌어요", checked, criterion, conclusion: "어디서 들어왔든 덜 사고 있어요. 광고보다 가게 쪽(상세페이지 · 가격 · 품절 옵션 · 배송 일정 · 리뷰)을 먼저 확인해 보세요." });
      else
        findings.push({ level: "warn", title: "전체 구매전환율이 떨어졌는데 일부 경로 때문이에요", checked, criterion, conclusion: `떨어진 경로: ${fell.map((r) => r.label).join(", ") || "뚜렷한 곳 없음 (작은 경로들이 조금씩)"}. 가게 전체보다 그 경로로 들어오는 손님이 달라졌는지 확인해 보세요.` });
    } else if (totalRel !== null && totalRel >= CHANGE) {
      findings.push({ level: "good", title: "전체 구매전환율이 올랐어요", checked, criterion, conclusion: rose.length * 3 >= Math.max(big.length, 1) * 2 ? "대부분의 경로에서 같이 올라, 가게 쪽(행사 · 가격 · 상세페이지)이 잘 먹힌 것으로 보여요." : `특히 ${rose.map((r) => r.label).join(", ")}에서 올랐어요.` });
    } else {
      findings.push({ level: "info", title: "전체 구매전환율은 크게 변하지 않았어요", checked, criterion, conclusion: `${CHANGE}% 넘는 변화가 없어요.` });
    }
  }

  // 2) 경로별로 전환율이 따로 떨어진 곳 (전체는 괜찮은데)
  if (prev) {
    const totalRel = tc.cvr !== null && total.prev?.cvr != null ? n(changeRate(tc.cvr, total.prev.cvr), 1) : null;
    if (totalRel === null || totalRel > -CHANGE)
      for (const r of big) {
        const rel = relChange(r);
        if (rel !== null && rel <= -CHANGE)
          findings.push({
            level: r.paid ? "bad" : "warn",
            title: `${r.label}: 이 경로만 구매전환율이 떨어졌어요`,
            checked: `${r.label} 구매전환율 ${pc(r.prev!.cvr)} → ${pc(r.cur!.cvr)} (${percent(rel, 1, true)}), ${L.visits} ${fmtNum(r.prev!.visits)} → ${fmtNum(r.cur!.visits)}. 전체는 ${pc(total.prev!.cvr)} → ${pc(tc.cvr)}`,
            criterion: `전체는 ${CHANGE}% 넘게 떨어지지 않았는데 이 경로만 ${CHANGE}% 넘게 떨어지면 이 경로 문제로 봐요 (두 기간 모두 ${L.visits} ${MIN_VISITS} 이상, 한쪽이라도 결제 ${MIN_PAYMENTS}건 이상일 때만)`,
            conclusion: r.paid
              ? "이 광고로 들어오는 손님이 예전보다 덜 사요. 키워드 · 노출 상품 · 광고 문구 · 타깃이 바뀌었는지 대행사에 확인해 보세요."
              : `이 경로로 들어오는 손님이 예전보다 덜 사요. 연결된 페이지(상품 · 이벤트)가 바뀌었는지 확인해 보세요.${r.maybePaid ? MAYBE_AD : ""}`,
          });
      }
  }

  // 3) 많이 들어오는데 덜 사는 경로 (선택 기간)
  for (const r of rows) {
    const c = r.cur;
    if (!c || c.visits < MIN_VISITS || (c.visitShare ?? 0) < BIG_SHARE || c.cvr === null || tc.cvr === null || tc.cvr === 0) continue;
    if (D(c.cvr).lt(D(tc.cvr).times(0.7)))
      findings.push({
        level: r.paid ? "warn" : "info",
        title: `${r.label}: 많이 들어오는데 덜 사요`,
        checked: `${curP} ${r.label} ${L.visits} ${fmtNum(c.visits)} (전체의 ${pc(c.visitShare)}), 구매전환율 ${pc(c.cvr)} — 전체 평균 ${pc(tc.cvr)}`,
        criterion: `전체 방문의 ${BIG_SHARE}% 이상을 차지하면서 구매전환율이 전체 평균의 70%보다 낮으면 '덜 사는 경로'로 봐요`,
        conclusion: r.paid
          ? "광고비를 쓰는 경로라면, 사려는 마음이 약한 손님(구경 · 비교만 하는 검색어)까지 데려오고 있을 수 있어요. 검색어 · 노출 상품을 확인해 보세요. 광고 손님이 원래 더 적게 사는 편이라 그 자체로 문제는 아니에요."
          : `이 경로 손님은 구경이 많은 편이에요. 큰 문제는 아니지만 첫 화면(대표 이미지 · 가격)이 이 손님들에게 맞는지 볼 만해요.${r.maybePaid ? MAYBE_AD : ""}`,
      });
  }

  // 4) 들어오는데 아무도 안 산 경로
  for (const r of rows) {
    const c = r.cur;
    if (!c || c.payments !== 0 || c.visits < MIN_VISITS) continue;
    findings.push({
      level: r.paid ? "bad" : r.maybePaid ? "warn" : "info",
      title: `${r.label}: ${L.visits} ${fmtNum(c.visits)}인데 구매 0건`,
      checked: `${curP} ${r.label} ${L.visits} ${fmtNum(c.visits)}, ${L.payments} 0`,
      criterion: `${L.visits} ${MIN_VISITS} 이상인데 구매가 한 건도 없으면 표시해요`,
      conclusion: r.external
        ? `이 브랜드가 하는 ${networkLabel(r.network)} 광고(설정 › 브랜드에 적은 외부 광고)로 들어온 손님인데 아무도 안 샀어요. 비용 대비 효과가 없을 수 있어요. 그 광고 대행사 보고서의 클릭 · 구매 숫자와 이 숫자가 맞는지, 광고가 어느 페이지로 연결되는지 확인 필요해요.`
        : r.notAd
          ? `이 브랜드는 ${networkLabel(r.network)} 광고를 하지 않는다고 설정돼 있어서, 게시물 · 링크 공유로 들어온 손님으로 봐요. 비용은 들지 않아요. 참고만 하세요.`
          : r.paid
        ? "네이버 광고로 들어온 손님이에요. 비용 대비 효과가 없을 수 있으니 어떤 캠페인인지, 클릭이 정상인지 확인 필요해요."
        : r.maybePaid
          ? "광고 회사 · SNS 주소예요. 이곳에 광고(예: 메타 · 크리테오 리타게팅)를 하고 있다면 비용 대비 효과가 없을 수 있으니 누가 집행하는 광고인지 확인 필요해요. 광고가 아니라 게시물 공유로 들어온 것이라면 비용은 들지 않아요."
          : "광고가 아니라면 비용은 안 들어요. 어떤 곳(블로그 · 카페 등)에서 들어오는지 참고만 하세요.",
    });
  }

  // 5) 싼 상품 위주로 사는 경로
  for (const r of rows) {
    const c = r.cur;
    if (!c || (c.visitShare ?? 0) < BIG_SHARE || c.aov === null || tc.aov === null || (c.payments ?? 0) < 5) continue;
    if (D(c.aov).lt(D(tc.aov).times(0.8)))
      findings.push({
        level: "info",
        title: `${r.label}: 한 번에 적게 사요`,
        checked: `${curP} ${r.label} 결제 1건당 ${wn(c.aov)} — 전체 평균 ${wn(tc.aov)}`,
        criterion: `큰 경로(방문 ${BIG_SHARE}% 이상, 결제 5건 이상) 중 결제 1건당 금액이 전체 평균의 80%보다 낮으면 표시해요`,
        conclusion: "이 경로 손님은 싼 옵션 · 작은 용량을 주로 사요. 광고 경로라면 광고가 싼 상품에 몰려 있지 않은지, 큰 용량 상품도 노출되는지 확인해 보세요.",
      });
  }

  // 6) 잘 사는 경로 (키울 여지)
  for (const r of rows) {
    const c = r.cur;
    if (!c || c.visits < MIN_VISITS || c.cvr === null || tc.cvr === null || tc.cvr === 0 || (c.payments ?? 0) < 3) continue;
    if (D(c.cvr).gte(D(tc.cvr).times(1.5)))
      findings.push({
        level: "good",
        title: `${r.label}: 들어오면 잘 사요`,
        checked: `${curP} ${r.label} 구매전환율 ${pc(c.cvr)} — 전체 평균 ${pc(tc.cvr)}, ${L.visits} ${fmtNum(c.visits)}`,
        criterion: "구매전환율이 전체 평균의 1.5배 이상이면 표시해요",
        conclusion: r.paid ? "효율이 좋은 광고 경로예요. 예산을 늘릴 여지가 있는지 볼 만해요." : "사려는 마음이 강한 손님이 오는 곳이에요. 이 경로로 더 들어오게 할 방법(찜 · 알림 · 재구매 안내 등)을 볼 만해요.",
      });
  }

  // 7) 광고 클릭 vs 가게 방문
  for (const a of ads) {
    if (a.clicks < MIN_VISITS) continue;
    const ratio = n(pct(a.visits, a.clicks), 1);
    if (ratio === null) continue;
    const low = ratio < 70;
    findings.push({
      level: low ? "warn" : "info",
      title: low ? `${a.label}: 광고 클릭에 비해 가게 방문이 적어요` : `${a.label}: 광고 클릭과 가게 방문이 비슷해요`,
      checked: `${curP} 광고 보고서 클릭 ${fmtNum(a.clicks)}번, 스마트스토어 통계 '${a.label}' 방문 ${fmtNum(a.visits)}번 (클릭의 ${pc(ratio)})`,
      criterion: "방문이 클릭의 70%보다 적으면 표시해요. 두 숫자는 세는 방식이 달라(같은 사람이 여러 번 누르면 방문은 한 번 등) 원래 조금 차이가 나요",
      conclusion: low
        ? "클릭은 됐는데 가게에 도착하지 않은 경우가 많아요. 광고가 다른 페이지(다른 상품 · 품절 상품)로 연결되지 않는지, 비정상 클릭이 많은지 확인 필요해요."
        : "광고 클릭이 가게 방문으로 잘 이어지고 있어요.",
    });
  }

  const order = { bad: 0, warn: 1, good: 2, info: 3 } as const;
  findings.sort((a, b) => order[a.level] - order[b.level]);
  const problems = findings.filter((f) => f.level === "bad" || f.level === "warn");
  const summary = problems.length
    ? `확인이 필요한 곳 ${problems.length}개: ${problems.slice(0, 3).map((f) => f.title).join(" / ")}`
    : "경로별로 뚜렷한 문제는 보이지 않아요.";
  return {
    rows,
    total,
    findings,
    summary,
    criteria: [
      `구매전환율 = ${L.payments} ÷ ${L.visits}. ${L.visits}가 ${MIN_VISITS}보다 적은 경로는 우연히 크게 흔들려서 판단하지 않아요`,
      `'변했다'는 ${CHANGE}% 넘게 바뀐 경우예요`,
      ext === null
        ? "'광고'는 경로 이름에 '광고'가 있는 네이버 광고예요. criteo · facebook 같은 주소는 광고일 수도, 게시물 공유일 수도 있어 '광고일 수 있음'으로 표시해요. 설정 › 브랜드에서 이 브랜드가 하는 외부 광고를 고르면 정확히 나눠요"
        : `'광고'는 네이버 광고${ext.length ? `와 이 브랜드가 하는 외부 광고(${ext.map(networkLabel).join(", ")})` : ""}예요. 그 밖의 광고 회사 · SNS 주소는 이 브랜드가 광고하지 않는 곳이라 게시물 · 링크 공유로 봐요 (설정 › 브랜드 기준)`,
      "경로별 숫자는 스마트스토어 통계 기준이라 광고 보고서의 전환수 · 전환매출과 다를 수 있어요",
    ],
  };
}

export const periodDays = (p: { start: string; end: string }) => daysBetween(p);
