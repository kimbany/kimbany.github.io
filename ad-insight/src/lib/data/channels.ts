import "server-only";
import { prisma } from "@/lib/db/client";
import { type Basis, type ChannelAdCheck, type ChannelStatRow, type ResolvedPeriod, analyzeChannels, resolvePeriod } from "@/lib/analysis/channels";
import { activeSources } from "./mode";
import { daysBetween } from "./period";

const iso = (d: Date) => d.toISOString().slice(0, 10);
type Range = { start: string; end: string };

/** 브랜드의 유입 경로별 줄 중 두 기간 안에서 시작하는 것만 읽는다 */
export async function loadChannelRows(brandId: string, ranges: Range[]): Promise<ChannelStatRow[]> {
  const from = ranges.map((r) => r.start).sort()[0];
  const to = ranges.map((r) => r.end).sort().at(-1)!;
  const list = await prisma.storeChannelStat.findMany({ where: { brandId, periodStart: { gte: new Date(from), lte: new Date(to) } } });
  return list.map((r) => ({
    periodStart: iso(r.periodStart),
    periodEnd: iso(r.periodEnd),
    basis: r.basis,
    path1: r.path1,
    path2: r.path2,
    path3: r.path3,
    visits: r.visits,
    payments: r.payments,
    sales: r.sales === null ? null : r.sales.toString(),
  }));
}

/** 이 브랜드에 유입 경로별 데이터가 있는 기간 (안내용) */
export async function channelCoverage(brandId: string) {
  const rows = await prisma.storeChannelStat.findMany({ where: { brandId, path1: "전체", path2: "전체", path3: "전체" } });
  const daily = rows.filter((r) => iso(r.periodStart) === iso(r.periodEnd)).map((r) => iso(r.periodStart)).sort();
  const ranges = [...new Set(rows.filter((r) => iso(r.periodStart) !== iso(r.periodEnd)).map((r) => `${iso(r.periodStart)}~${iso(r.periodEnd)}`))].sort();
  return { firstDay: daily[0] ?? null, lastDay: daily.at(-1) ?? null, dayCount: new Set(daily).size, ranges };
}

/**
 * 광고 보고서 클릭 vs 스토어 '네이버 광고' 경로 방문 (방문 횟수 기준일 때만).
 * 광고 숫자가 기간의 모든 날에 있을 때만 비교한다.
 */
async function adChecks(brandId: string, cur: Extract<ResolvedPeriod, { ok: true }>): Promise<ChannelAdCheck[]> {
  if (cur.basis !== "SESSION") return [];
  const ads = await prisma.adDailyStat.findMany({
    where: { brandId, level: "campaign", breakdown: "", statDate: { gte: new Date(cur.start), lte: new Date(cur.end) }, source: { in: activeSources() } },
  });
  const days = daysBetween(cur);
  const out: ChannelAdCheck[] = [];
  for (const [platform, path2, label] of [
    ["NAVER_SA", "검색 광고", "네이버 검색광고"],
    ["NAVER_GFA", "디스플레이 광고", "네이버 디스플레이 광고(GFA)"],
  ] as const) {
    const rows = ads.filter((a) => a.platform === platform);
    if (new Set(rows.map((a) => iso(a.statDate))).size < days) continue;
    const visits = cur.channels.filter((c) => c.key.startsWith(`네이버 광고|${path2}|`)).reduce((s, c) => s + c.visits, 0);
    if (!visits) continue;
    out.push({ label, clicks: rows.reduce((s, a) => s + Number(a.clicks), 0), visits });
  }
  return out;
}

/** 선택 기간 vs 비교 기간. 두 기간이 같은 기준(방문수 / 방문 고객수)일 때만 비교한다 */
export async function compareChannels(brandId: string, range: Range, compare: Range | null) {
  const brand = await prisma.brand.findUnique({ where: { id: brandId } });
  const externalAds = brand?.externalAds == null ? null : brand.externalAds.split(",").filter(Boolean);
  const rows = await loadChannelRows(brandId, compare ? [range, compare] : [range]);
  if (!rows.length) return { state: "empty" as const };
  const bases: Basis[] = ["SESSION", "CUSTOMER"];
  let best: { cur: ResolvedPeriod; prev: ResolvedPeriod | null } | null = null;
  for (const b of bases) {
    const cur = resolvePeriod(rows, range, b);
    const prev = compare ? resolvePeriod(rows, compare, b) : null;
    if (cur.ok && (!prev || prev.ok)) {
      best = { cur, prev };
      break;
    }
    if (!best || (!best.cur.ok && cur.ok) || (!best.cur.ok && !cur.ok && cur.hasAny && !best.cur.hasAny)) best = { cur, prev };
  }
  const { cur, prev } = best!;
  if (!cur.ok) return { state: "missing" as const, cur, prev };
  const analysis = analyzeChannels(cur, prev && prev.ok ? prev : null, await adChecks(brandId, cur), { externalAds });
  return { state: "ok" as const, cur, prev, analysis, externalAds };
}
