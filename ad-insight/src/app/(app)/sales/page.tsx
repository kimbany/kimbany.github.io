import { TrendChart } from "@/components/charts/trend-chart";
import { TermTip } from "@/components/common/kpi";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { decomposeSales } from "@/lib/calc/decompose";
import { getMarkers } from "@/lib/data/markers";
import { COMPARE_LABEL } from "@/lib/data/period";
import { getPeriodSummary } from "@/lib/data/summary";
import { num, percent, rangeLabel, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

export default async function SalesPage() {
  const { filters, brandIds } = await getScope();
  const [cur, prev, markers] = await Promise.all([
    getPeriodSummary(brandIds, filters.range),
    filters.compareRange ? getPeriodSummary(brandIds, filters.compareRange) : null,
    getMarkers(brandIds, filters.range),
  ]);
  const ok = (s: typeof cur | null) => s && s.store.visits.value && s.store.paymentCount.value && s.store.grossSales.value;
  const dec =
    ok(cur) && ok(prev)
      ? decomposeSales(
          { visits: prev!.store.visits.value!, payments: prev!.store.paymentCount.value!, sales: prev!.store.grossSales.value! },
          { visits: cur.store.visits.value!, payments: cur.store.paymentCount.value!, sales: cur.store.grossSales.value! },
        )
      : null;
  const missing = [
    !cur.store.visits.value && "이번 기간 방문수",
    !cur.store.paymentCount.value && "이번 기간 결제건수",
    !prev && "비교 기간 (위에서 비교 기준을 골라 주세요)",
    prev && !prev.store.grossSales.value && "비교 기간 매출",
    prev && !prev.store.visits.value && "비교 기간 방문수",
    prev && !prev.store.paymentCount.value && "비교 기간 결제건수",
  ].filter(Boolean);

  const rows: [string, string, string, string][] = [
    ["총매출", "grossSales", cur.store.grossSales.value ? won(cur.store.grossSales.value) : "데이터 없음", prev?.store.grossSales.value ? won(prev.store.grossSales.value) : "-"],
    ["환불", "netSales", cur.store.refundAmount.value ? won(cur.store.refundAmount.value) : "데이터 없음", prev?.store.refundAmount.value ? won(prev.store.refundAmount.value) : "-"],
    ["순매출", "netSales", cur.store.netSales.value ? won(cur.store.netSales.value) : "데이터 없음", prev?.store.netSales.value ? won(prev.store.netSales.value) : "-"],
    ["결제건수", "paymentCount", cur.store.paymentCount.value ? num(cur.store.paymentCount.value) : "데이터 없음", prev?.store.paymentCount.value ? num(prev.store.paymentCount.value) : "-"],
    ["방문수", "visits", cur.store.visits.value ? num(cur.store.visits.value) : "데이터 없음", prev?.store.visits.value ? num(prev.store.visits.value) : "-"],
    ["판매자 할인", "sellerDiscount", cur.store.sellerDiscount.value ? won(cur.store.sellerDiscount.value) : "데이터 없음", prev?.store.sellerDiscount.value ? won(prev.store.sellerDiscount.value) : "-"],
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="매출 분석" desc={`${rangeLabel(filters.range.start, filters.range.end)} · 비교: ${filters.compareRange ? `${COMPARE_LABEL[filters.compare]} (${rangeLabel(filters.compareRange.start, filters.compareRange.end)})` : "없음"}`} />
      <Card>
        <CardHeader title="매출이 왜 바뀌었나" desc="매출 = 방문수 × 구매전환율 × 건당 매출. 세 가지가 각각 얼마나 영향을 줬는지 나눠 봤어요." />
        {dec ? (
          <div className="space-y-3 p-4">
            <EasyNote>
              매출이 {won(dec.total, { sign: true })} 바뀌었어요. 그중 <b>손님 수</b> 변화 때문이 {won(dec.visits, { sign: true })}, <b>사는 비율</b> 변화 때문이 {won(dec.cvr, { sign: true })}, <b>한 번에 쓰는 돈</b> 변화 때문이 {won(dec.aov, { sign: true })}예요.
              세 숫자를 더하면 전체 변화와 같아요. (이건 산수로 나눈 것이고, 무엇이 그 변화를 일으켰는지는 따로 확인해야 해요.)
            </EasyNote>
            <table className="w-full text-[13px]">
              <thead className="text-left text-[12px] text-muted">
                <tr><th className="py-1">요소</th><th className="py-1 text-right">비교 기간</th><th className="py-1 text-right">이번 기간</th><th className="py-1 text-right">매출 영향</th></tr>
              </thead>
              <tbody>
                <tr className="border-t border-line"><td className="py-1.5">방문수 <TermTip term="visits" /></td><td className="num text-right">{num(dec.before.visits)}</td><td className="num text-right">{num(dec.after.visits)}</td><td className="num text-right font-medium">{won(dec.visits, { sign: true })}</td></tr>
                <tr className="border-t border-line"><td className="py-1.5">구매전환율 <TermTip term="cvr" /></td><td className="num text-right">{percent(dec.before.cvr, 2)}</td><td className="num text-right">{percent(dec.after.cvr, 2)}</td><td className="num text-right font-medium">{won(dec.cvr, { sign: true })}</td></tr>
                <tr className="border-t border-line"><td className="py-1.5">건당 매출 <TermTip term="revenuePerPayment" /></td><td className="num text-right">{won(dec.before.aov)}</td><td className="num text-right">{won(dec.after.aov)}</td><td className="num text-right font-medium">{won(dec.aov, { sign: true })}</td></tr>
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-4 text-[13px] text-muted">
            <Badge tone="warn">데이터 부족</Badge> 나눠 보려면 두 기간 모두 일별 매출 · 방문수 · 결제건수가 필요해요. 빠진 것: {missing.join(", ") || "일부 날짜의 값"}. 스마트스토어 통계 파일을 <a className="text-primary underline" href="/data">데이터 관리</a>에서 올려 주세요.
          </div>
        )}
      </Card>
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="일별 매출" />
          <div className="p-4">
            <TrendChart data={cur.series} markers={markers} series={[{ key: "grossSales", label: "총매출", color: "#2563EB" }, { key: "netSales", label: "순매출", color: "#15803D" }, { key: "visits", label: "방문수", color: "#737B87" }]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="숫자 요약" />
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-muted"><tr><th className="px-4 py-1" /><th className="px-4 py-1 text-right">이번</th><th className="px-4 py-1 text-right">비교</th></tr></thead>
            <tbody>
              {rows.map(([k, t, a, b]) => (
                <tr key={k} className="border-t border-line"><td className="px-4 py-1.5">{k} <TermTip term={t} /></td><td className="num px-4 text-right">{a}</td><td className="num px-4 text-right text-muted">{b}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}
