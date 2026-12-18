import Link from "next/link";
import { ReportActions } from "@/components/reports/report-actions";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { campaignsBelowRoas } from "@/lib/calc/event";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import { addDays, compareRange, daysBetween } from "@/lib/data/period";
import { getPeriodSummary, type PeriodSummary } from "@/lib/data/summary";
import { percent, rangeLabel, times, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

type T = "daily" | "weekly" | "monthly";
const LABEL: Record<T, string> = { daily: "일간", weekly: "주간", monthly: "월간" };

function rangeFor(t: T, today: string) {
  const y = addDays(today, -1);
  if (t === "daily") return { start: y, end: y };
  if (t === "weekly") return { start: addDays(today, -7), end: y };
  const [yy, mm] = today.split("-").map(Number);
  const first = new Date(Date.UTC(yy, mm - 2, 1)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(yy, mm - 1, 0)).toISOString().slice(0, 10);
  return { start: first, end: last };
}

function change(a: { toString(): string } | null, b: { toString(): string } | null) {
  if (a === null || b === null || Number(b.toString()) <= 0) return "-";
  const r = (Number(a.toString()) / Number(b.toString()) - 1) * 100;
  return `${r > 0 ? "+" : ""}${r.toFixed(1)}%`;
}

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ t?: string; from?: string; to?: string }> }) {
  const { filters, brandIds, brands } = await getScope();
  const sp = await searchParams;
  const t: T = sp.t === "daily" || sp.t === "monthly" ? sp.t : "weekly";
  const range = rangeFor(t, filters.today);
  const prevRange = compareRange(range, "previous")!;
  const [cur, prev] = await Promise.all([getPeriodSummary(brandIds, range), getPeriodSummary(brandIds, prevRange)]);
  const facts = (await Promise.all(brandIds.map((b) => loadVerificationFacts(b, undefined, range)))).filter((f): f is NonNullable<typeof f> => f !== null);
  const watch = facts.flatMap((f) => verifyAgencyReport("", f).mustWatch.map((w) => ({ ...w, brand: f.brandName })));
  const low = facts.flatMap((f) => campaignsBelowRoas(f.campaigns).campaigns.map((c) => ({ brand: f.brandName, ...c })));

  const kv = (s: PeriodSummary) => ({
    gross: s.store.grossSales.value,
    net: s.store.netSales.value,
    ad: s.derived.totalAdSpend.value,
    ratio: s.derived.adCostRatio.ok ? s.derived.adCostRatio.value : null,
    mer: s.derived.mer.ok ? s.derived.mer.value : null,
  });
  const a = kv(cur);
  const b = kv(prev);
  const rows: [string, string, string, string][] = [
    ["총매출", a.gross ? won(a.gross) : "데이터 없음", b.gross ? won(b.gross) : "데이터 없음", change(a.gross, b.gross)],
    ["순매출", a.net ? won(a.net) : "데이터 없음", b.net ? won(b.net) : "데이터 없음", change(a.net, b.net)],
    ["광고비", a.ad ? won(a.ad) : "데이터 없음", b.ad ? won(b.ad) : "데이터 없음", change(a.ad, b.ad)],
    ["매출 대비 광고비", a.ratio ? percent(a.ratio, 1) : "계산 불가", b.ratio ? percent(b.ratio, 1) : "계산 불가", "-"],
    ["MER", a.mer ? times(a.mer) : "계산 불가", b.mer ? times(b.mer) : "계산 불가", "-"],
  ];
  const noData = !a.gross && !a.ad;
  const title = `${LABEL[t]}보고서_${range.start}_${range.end}`;
  const brandLabel = brands.filter((x) => brandIds.includes(x.id)).map((x) => x.name).join(" · ");
  const summary = noData
    ? "이 기간에는 데이터가 없어요. 데이터 관리에서 보고서를 올리거나 API 를 연결해 주세요."
    : [
        a.gross && b.gross ? `매출은 지난 기간보다 ${change(a.gross, b.gross)} 바뀌었어요.` : "",
        a.ratio ? `번 돈의 ${percent(a.ratio, 1)}를 광고비로 썼어요.` : "",
        low.length ? `광고비보다 덜 판 캠페인이 ${low.length}개 있어요.` : "",
      ].filter(Boolean).join(" ");

  return (
    <div className="space-y-4">
      <PageHeader title="보고서" desc="일간 · 주간 · 월간 요약을 만들어 인쇄하거나 파일로 받을 수 있어요. 외부로 자동 발송하지 않아요." right={<ReportActions title={title} rows={[["항목", "이번 기간", "지난 기간", "변화"], ...rows]} />} />
      <div className="flex gap-2 print:hidden">
        {(["daily", "weekly", "monthly"] as T[]).map((k) => (
          <Link key={k} href={`/reports?t=${k}`} className={`rounded-md border px-3 py-1 text-[13px] ${k === t ? "border-primary text-primary" : "border-line text-muted"}`}>
            {LABEL[k]}
          </Link>
        ))}
      </div>
      <div id="report" className="space-y-4">
        <Card>
          <CardHeader title={`${LABEL[t]} 보고서 · ${brandLabel}`} desc={`${rangeLabel(range.start, range.end)} (${daysBetween(range)}일) · 비교: ${rangeLabel(prevRange.start, prevRange.end)}`} right={cur.usedDemo ? <Badge tone="warn">데모 데이터 포함</Badge> : null} />
          <div className="p-4">
            <EasyNote title="한 줄 요약">{summary}</EasyNote>
          </div>
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-2">항목</th><th className="px-4 py-2 text-right">이번 기간</th><th className="px-4 py-2 text-right">지난 기간</th><th className="px-4 py-2 text-right">변화</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r[0]} className="border-t border-line">
                  <td className="px-4 py-2">{r[0]}</td>
                  <td className="num px-4 py-2 text-right">{r[1]}</td>
                  <td className="num px-4 py-2 text-right text-muted">{r[2]}</td>
                  <td className="num px-4 py-2 text-right">{r[3]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <CardHeader title="꼭 볼 것" desc="최근 행사 · 캠페인 데이터 기준" />
          <ul className="space-y-2 p-4 text-[13px]">
            {watch.length === 0 ? <li className="text-muted">특별히 볼 항목이 없어요.</li> : null}
            {watch.slice(0, 6).map((w) => (
              <li key={w.brand + w.title}>
                <b>{w.brand} · {w.title}</b> — {w.easy}
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title="다음에 할 일" />
          <ul className="list-disc space-y-1 p-4 pl-8 text-[13px]">
            {low.length ? <li>광고비보다 덜 판 캠페인({low.map((c) => c.name).join(", ")})을 왜 켜 두는지 대행사에 물어보기</li> : null}
            <li>원가를 등록해 손익분기 ROAS 확인하기 (<Link className="text-primary underline" href="/costs">상품 원가 관리</Link>)</li>
            <li>대행사 보고서가 오면 <Link className="text-primary underline" href="/agency">광고대행사 검증</Link>에 붙여넣기</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
