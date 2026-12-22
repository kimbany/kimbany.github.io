import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { TermTip } from "@/components/common/kpi";
import type { Calc } from "@/lib/calc/decimal";
import { getPeriodSummary, type MetricValue } from "@/lib/data/summary";
import { percent, rangeLabel, times, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

const mv = (m: MetricValue) => (m.value === null ? "데이터 없음" : won(m.value));
const pc = (c: Calc) => (c.ok ? percent(c.value, 1) : c.reason === "missing" ? "데이터 없음" : "계산 불가");

export default async function AdsPage() {
  const { filters, brandIds } = await getScope();
  const s = await getPeriodSummary(brandIds, filters.range);
  const over =
    s.derived.adRevenueSimpleSum.value && s.store.grossSales.value ? s.derived.adRevenueSimpleSum.value.minus(s.store.grossSales.value) : null;

  const rows: [string, string, string?][] = [
    ["검색광고(SA) 광고비", mv(s.sa.spend), "adSpend"],
    ["GFA 광고비", mv(s.gfa.spend), "adSpend"],
    ["메타 광고비", mv(s.meta.spend), "adSpend"],
    ["전체 광고비", mv(s.derived.totalAdSpend), "adSpend"],
    ["SA 구매전환매출 (네이버 집계)", mv(s.sa.conversionRevenue), "adRevenue"],
    ["GFA 구매전환매출 (네이버 집계)", mv(s.gfa.conversionRevenue), "adRevenue"],
    ["메타 구매 전환값 (메타 집계)", mv(s.meta.conversionRevenue), "adRevenue"],
    ["실제 스토어 총매출", mv(s.store.grossSales), "grossSales"],
    ["실제 스토어 순매출", mv(s.store.netSales), "netSales"],
    ["실제 매출 대비 광고비", pc(s.derived.adCostRatio), "adCostRatio"],
    ["MER (순매출 ÷ 광고비)", s.derived.mer.ok ? times(s.derived.mer.value) : "데이터 없음", "mer"],
    ["광고비 뺀 매출 (원가 전)", s.derived.netAfterAdSpend ? won(s.derived.netAfterAdSpend) : "데이터 없음", "netAfterAdSpend"],
    ["SA ROAS", pc(s.derived.saRoas), "roas"],
    ["GFA ROAS", pc(s.derived.gfaRoas), "roas"],
    ["메타 ROAS (메타 집계)", pc(s.derived.metaRoas), "roas"],
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="광고 통합 분석" desc={`검색광고 · GFA · 메타 · 실제 매출을 한 화면에서 · ${rangeLabel(filters.range.start, filters.range.end)}`} />
      {over && over.gt(0) ? (
        <EasyNote title="주의">
          광고마다 각자 말하는 광고 매출을 더하면 {won(s.derived.adRevenueSimpleSum.value)}로, 실제 가게 총매출 {won(s.store.grossSales.value)}보다 {won(over)} 많아요. 두 광고가 같은 주문을 각자 자기
          덕분이라고 셌을 수 있어요. 그래서 이 화면은 두 숫자를 더해 &quot;광고 매출&quot;이라고 부르지 않아요. (초과했다는 사실만으로 중복이라고 확정할 수는 없어요.)
        </EasyNote>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="지표" desc="광고 플랫폼 숫자(위)와 실제 가게 숫자(아래)를 나눠서 보세요" />
          <table className="w-full text-[13px]">
            <tbody>
              {rows.map(([k, v, t]) => (
                <tr key={k} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">
                    <span className="inline-flex items-center gap-1">
                      {k} {t ? <TermTip term={t} /> : null}
                    </span>
                  </td>
                  <td className="num px-4 py-2 text-right font-medium">{v}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card>
          <CardHeader title="플랫폼마다 세는 방법이 달라요" />
          <div className="space-y-3 p-4 text-[13px] leading-relaxed">
            <p>
              <Badge tone="info">검색광고(SA)</Badge> 광고를 <b>클릭한</b> 뒤 일정 기간 안에 산 주문을 셉니다. 직접 전환(클릭한 상품을 산 경우)과 간접 전환(다른 상품을 산 경우)이 섞여 있을 수 있어요. 광고비(salesAmt)는 부가세가
              포함된 금액이에요.
            </p>
            <p>
              <Badge tone="info">GFA</Badge> 클릭뿐 아니라 광고를 <b>보기만 하고</b> 나중에 산 주문도 셀 수 있어요. 그래서 검색광고보다 ROAS가 높게 나오기 쉬워요.
            </p>
            <p>
              <Badge tone="info">메타</Badge> 광고 세트마다 정한 기준(보통 클릭 후 7일 · 본 뒤 1일)으로 구매를 세요. 보기만 한 사람의 구매도 들어갈 수 있고, 숫자가 28일 동안 조금씩 바뀔 수 있어요. 메타가 부르는 광고비는 &lsquo;추정치&rsquo;예요.
            </p>
            <p>
              <Badge>실제 스토어 매출</Badge> 광고와 상관없이 가게에서 실제로 결제된 금액이에요. 판단은 이 숫자를 기준으로 하는 게 안전해요 (MER · 광고비율).
            </p>
            <p className="text-muted">
              광고가 없었어도 생겼을 매출(자연 매출)과 광고 때문에 &quot;추가로&quot; 생긴 매출(순증 매출)은 달라요. 주문 단위로 중복을 걸러낼 수 있는 데이터가 생기기 전까지는 추정치를 실제값처럼 보여 주지 않아요.
            </p>
          </div>
        </Card>
      </div>
    </div>
  );
}
