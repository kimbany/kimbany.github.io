import Link from "next/link";
import { DataTable } from "@/components/table/data-table";
import { Badge, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { BASIS_LABEL, type ChannelCompareRow, type ChannelFinding, networkLabel } from "@/lib/analysis/channels";
import { channelCoverage, compareChannels } from "@/lib/data/channels";
import { type EventWindow, effectiveWindow } from "@/lib/data/event-facts";
import { activeSources } from "@/lib/data/mode";
import { prisma } from "@/lib/db/client";
import { pp, rangeLabel } from "@/lib/format";
import { getScope } from "@/lib/scope";

const TONE = { bad: "bad", warn: "warn", good: "good", info: "info" } as const;
const LEVEL = { bad: "확인 필요", warn: "살펴보기", good: "좋아요", info: "참고" } as const;

function tableRow(r: ChannelCompareRow) {
  return {
    label: r.label,
    paid: r.external ? `광고 (${networkLabel(r.network).split(" ")[0]})` : r.paid ? "광고" : r.maybePaid ? "광고일 수 있음" : r.notAd ? "공유 (광고 안 함)" : "",
    prevVisits: r.prev?.visits ?? null,
    curVisits: r.cur?.visits ?? null,
    visitsChange: r.visitsChange,
    visitShare: r.cur?.visitShare ?? null,
    curPayments: r.cur?.payments ?? null,
    prevCvr: r.prev?.cvr ?? null,
    curCvr: r.cur?.cvr ?? null,
    cvrDiff: r.cvrDiff === null ? null : pp(r.cvrDiff),
    curAov: r.cur?.aov ?? null,
    curSales: r.cur?.sales ?? null,
    salesShare: r.cur?.salesShare ?? null,
  };
}

function Finding({ f }: { f: ChannelFinding }) {
  return (
    <li className="space-y-1 rounded-md border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={TONE[f.level]}>{LEVEL[f.level]}</Badge>
        <span className="font-medium">{f.title}</span>
      </div>
      <dl className="grid gap-1 pt-1 text-[12px] sm:grid-cols-[72px_minmax(0,1fr)]">
        <dt className="font-semibold">확인한 것</dt>
        <dd className="text-muted">{f.checked}</dd>
        <dt className="font-semibold">판단 기준</dt>
        <dd className="text-muted">{f.criterion}</dd>
        <dt className="font-semibold">결론</dt>
        <dd>{f.conclusion}</dd>
      </dl>
    </li>
  );
}

export default async function TrafficPage({ searchParams }: { searchParams: Promise<{ event?: string }> }) {
  const { brands, brandIds, filters } = await getScope();
  const { event } = await searchParams;
  const promos = await prisma.promotion.findMany({ where: { brandId: { in: brandIds }, source: { in: activeSources() } }, orderBy: { startDate: "desc" } });
  const promo = promos.find((p) => p.id === event);
  const win = promo ? (promo.comparison as unknown as Partial<EventWindow>) : null;
  const eff = win?.preStart && win.preEnd && win.postStart && win.postEnd ? effectiveWindow(win as EventWindow) : null;

  // 기간: 행사를 고르면 행사 전 vs 행사 중(어제까지), 아니면 위에서 고른 기간 vs 비교 기간
  const range = eff && !eff.notStarted ? { start: eff.window.postStart, end: eff.window.postEnd } : filters.range;
  const compare = eff && !eff.notStarted ? { start: eff.window.preStart, end: eff.window.preEnd } : filters.compareRange;
  const targets = promo ? [promo.brandId] : brandIds;
  const results = await Promise.all(
    targets.map(async (id) => ({ brand: brands.find((b) => b.id === id)?.name ?? id, id, res: await compareChannels(id, range, compare), cov: await channelCoverage(id) })),
  );
  const any = results.some((r) => r.res.state !== "empty");

  return (
    <div className="space-y-4">
      <PageHeader
        title="고객 및 유입"
        desc={`손님이 어디서 들어왔는지(검색광고 · 디스플레이 광고 · 직접 방문 등)와, 경로마다 얼마나 사는지 비교해요. 지금: ${rangeLabel(range.start, range.end)}${compare ? ` · 비교: ${rangeLabel(compare.start, compare.end)}` : ""}`}
      />
      <EasyNote>
        스마트스토어 통계의 <b>유입 경로별</b> 표를 올리면, 경로마다 <b>구매전환율(산 사람 ÷ 들어온 사람)</b>을 비교해서
        &lsquo;광고가 덜 살 손님을 데려오는지&rsquo;, &lsquo;모든 손님이 같이 덜 사는지(상세페이지 · 가게 쪽)&rsquo;를 나눠 봐요. 위쪽 기간 선택을 바꾸면 비교 기간도 바뀌어요.
      </EasyNote>

      {promos.length ? (
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="text-muted">행사 전후로 보기:</span>
          <Link href="/traffic" className={!promo ? "font-medium text-primary" : "text-muted"}>위에서 고른 기간</Link>
          {promos.slice(0, 6).map((p) => (
            <Link key={p.id} href={`/traffic?event=${p.id}`} className={promo?.id === p.id ? "font-medium text-primary" : "text-muted"}>
              {p.name}
            </Link>
          ))}
          {eff?.notStarted ? <span className="text-warn">이 행사는 아직 시작 전이라 위에서 고른 기간으로 보여 드려요.</span> : null}
          {eff?.clipped && !eff.notStarted ? <span className="text-muted">(행사가 진행 중이라 어제까지만 봐요)</span> : null}
        </div>
      ) : null}

      {!any ? (
        <Card>
          <Empty
            title="유입 경로별 데이터가 아직 없어요"
            desc="스마트스토어 판매자센터 › 통계 › 마케팅 분석 › 유입 경로별 표를 날짜 '일별'로 내려받아, 데이터 관리 › 업로드에서 종류 '스마트스토어 유입 경로별 (방문 · 구매)'로 올려 주세요."
            action={<Link href="/data" className="text-[13px] font-medium text-primary">데이터 관리로 가기</Link>}
          />
        </Card>
      ) : null}

      {results.map(({ brand, id, res, cov }) => {
        if (res.state === "empty") return null;
        const covText = [
          cov.dayCount ? `일별 ${cov.firstDay} ~ ${cov.lastDay} (${cov.dayCount}일)` : null,
          cov.ranges.length ? `기간 합계 ${cov.ranges.map((r) => r.replace("~", " ~ ")).join(", ")}` : null,
        ].filter(Boolean).join(" · ");
        if (res.state === "missing") {
          const m = res.cur.ok ? null : res.cur;
          return (
            <Card key={id}>
              <CardHeader title={`${brand} · 유입 경로 비교`} desc={`올린 데이터: ${covText || "없음"}`} />
              <div className="space-y-2 p-4 text-[13px]">
                <p>
                  {rangeLabel(range.start, range.end)}의 경로별 숫자가 모두 있지 않아 비교하지 않았어요. 빠진 날:{" "}
                  <b>{m!.missingDays.slice(0, 7).join(", ")}{m!.missingDays.length > 7 ? ` 외 ${m!.missingDays.length - 7}일` : ""}</b>
                </p>
                <p className="text-muted">
                  기간 합계를 날짜별로 나누면 틀린 숫자가 되기 때문에, 모든 날이 있는 기간만 비교해요. 위쪽 기간을 올린 데이터 안으로 바꾸거나, 빠진 날짜의 유입 경로별 표(일별)를 올려 주세요.
                  {m!.missingDays.includes(filters.today) ? " 오늘 숫자는 내일 올라와요 — 끝 날짜를 어제로 해 주세요." : ""}
                </p>
              </div>
            </Card>
          );
        }
        const { cur, prev, analysis } = res;
        const L = BASIS_LABEL[cur.basis];
        const prevMissing = prev && !prev.ok ? prev : null;
        return (
          <div key={id} className="space-y-4">
            <Card>
              <CardHeader
                title={`${brand} · 어디가 문제일 수 있는지`}
                desc={`${rangeLabel(cur.start, cur.end)}${prev?.ok ? ` vs ${rangeLabel(prev.start, prev.end)}` : ""} · 기준: ${L.visits} · 올린 데이터: ${covText}`}
              />
              <div className="space-y-3 p-4">
                <p className="rounded-md bg-subtle px-3 py-2 text-[13px] font-medium">{analysis.summary}</p>
                {res.externalAds === null && analysis.rows.some((r) => r.maybePaid) ? (
                  <p className="text-[12px] text-muted">
                    facebook · criteo 같은 주소가 광고인지 공유인지 알 수 없어 &lsquo;광고일 수 있음&rsquo;으로 봤어요.{" "}
                    <Link href="/settings" className="text-primary underline">설정 › 브랜드</Link>에서 이 브랜드가 하는 외부 광고를 고르면 정확히 나눠요.
                  </p>
                ) : null}
                {prevMissing ? (
                  <p className="text-[12px] text-warn">
                    비교 기간({rangeLabel(prevMissing.start, prevMissing.end)})은 빠진 날({prevMissing.missingDays.length}일)이 있어 기간 비교는 빼고, 선택 기간만 봤어요.
                  </p>
                ) : null}
                {analysis.findings.length ? (
                  <ul className="space-y-2">{analysis.findings.map((f, i) => <Finding key={i} f={f} />)}</ul>
                ) : (
                  <p className="text-[13px] text-muted">표시할 내용이 없어요.</p>
                )}
                <details className="text-[12px] text-muted">
                  <summary className="cursor-pointer">어떤 기준으로 봤나요?</summary>
                  <ul className="mt-1 list-disc space-y-0.5 pl-5">{analysis.criteria.map((c) => <li key={c}>{c}</li>)}</ul>
                </details>
              </div>
            </Card>
            <Card>
              <CardHeader title={`${brand} · 경로별 숫자`} desc={`맨 위 '전체'가 모든 경로의 합계예요. ${L.visits}가 많은 순.`} />
              <DataTable
                tableId="traffic-channels"
                fileName={`유입경로_${brand}_${cur.start}_${cur.end}`}
                columns={[
                  { key: "label", label: "경로" },
                  { key: "paid", label: "광고?" },
                  { key: "prevVisits", label: `${L.visits} (비교)`, kind: "num" },
                  { key: "curVisits", label: `${L.visits} (지금)`, kind: "num" },
                  { key: "visitsChange", label: "방문 변화", kind: "pct" },
                  { key: "visitShare", label: "방문 비중", kind: "pct" },
                  { key: "curPayments", label: L.payments, kind: "num" },
                  { key: "prevCvr", label: "구매전환율 (비교)", kind: "pct" },
                  { key: "curCvr", label: "구매전환율 (지금)", kind: "pct" },
                  { key: "cvrDiff", label: "전환율 차이" },
                  { key: "curAov", label: "결제 1건당", kind: "won" },
                  { key: "curSales", label: "판매금액", kind: "won", hidden: true },
                  { key: "salesShare", label: "판매금액 비중", kind: "pct" },
                ]}
                rows={[tableRow(analysis.total), ...analysis.rows.map(tableRow)]}
              />
            </Card>
          </div>
        );
      })}
    </div>
  );
}
