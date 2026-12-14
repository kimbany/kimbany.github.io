import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { addDays } from "@/lib/data/period";
import { getPeriodSummary } from "@/lib/data/summary";
import { prisma } from "@/lib/db/client";
import { num, percent, shortDate, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

export default async function TodayPage() {
  const { filters, brandIds } = await getScope();
  const today = filters.today;
  const yesterday = addDays(today, -1);
  const [t, y, w] = await Promise.all([
    getPeriodSummary(brandIds, { start: today, end: today }),
    getPeriodSummary(brandIds, { start: yesterday, end: yesterday }),
    getPeriodSummary(brandIds, { start: addDays(today, -7), end: addDays(today, -7) }),
  ]);
  const accounts = await prisma.adAccount.findMany({ where: { brandId: { in: brandIds } }, select: { lastSyncedAt: true, freshness: true } });
  const lastSync = accounts.map((a) => a.lastSyncedAt).filter(Boolean).sort().at(-1) as Date | undefined;

  const cols = [
    { label: "오늘 (지금까지)", s: t },
    { label: `어제 ${shortDate(yesterday)}`, s: y },
    { label: "지난주 같은 요일", s: w },
  ];
  const line = (f: (s: typeof t) => string) => cols.map((c) => f(c.s));
  const rows: [string, string[]][] = [
    ["총매출", line((s) => (s.store.grossSales.value ? won(s.store.grossSales.value) : "데이터 없음"))],
    ["광고비", line((s) => (s.derived.totalAdSpend.value ? won(s.derived.totalAdSpend.value) : "데이터 없음"))],
    ["결제건수", line((s) => (s.store.paymentCount.value ? num(s.store.paymentCount.value) : "데이터 없음"))],
    ["방문수", line((s) => (s.store.visits.value ? num(s.store.visits.value) : "데이터 없음"))],
    ["매출 대비 광고비", line((s) => (s.derived.adCostRatio.ok ? percent(s.derived.adCostRatio.value, 1) : "계산 불가"))],
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="오늘의 성과" right={<Badge tone="warn">실시간 아님</Badge>} />
      <EasyNote title="이 화면의 숫자는 언제 것인가요?">
        이 사이트는 네이버에서 데이터를 <b>정해진 시간마다</b> 가져와요. 그래서 &quot;실시간&quot;이 아니라 &quot;마지막으로 가져온 시각&quot; 기준이에요.
        {lastSync ? <> 마지막 수집: <b>{lastSync.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</b>.</> : <> 아직 API 로 자동 수집한 기록이 없어요. 업로드한 파일 · 데모 숫자만 있어요.</>}
        {" "}광고 전환 · 환불은 며칠 뒤에 늦게 반영되기도 해서, 오늘 · 어제 숫자는 나중에 바뀔 수 있어요 (잠정).
      </EasyNote>
      <Card>
        <CardHeader title="오늘 · 어제 · 지난주 같은 요일" />
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-muted">
              <tr><th className="px-4 py-2" />{cols.map((c) => <th key={c.label} className="px-4 py-2 text-right">{c.label}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map(([k, vs]) => (
                <tr key={k} className="border-t border-line">
                  <td className="px-4 py-2">{k}</td>
                  {vs.map((v, i) => <td key={i} className={`num px-4 py-2 text-right ${v === "데이터 없음" ? "text-muted" : ""}`}>{v}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <Card>
        <CardHeader title="시간대별 흐름" />
        <p className="p-4 text-[13px] text-muted">시간대별 광고비 · 매출은 검색광고 API(시간대 통계)와 커머스 API 를 연결하면 보여요. 지금은 연결 전이라 보여 드리지 않아요.</p>
      </Card>
    </div>
  );
}
