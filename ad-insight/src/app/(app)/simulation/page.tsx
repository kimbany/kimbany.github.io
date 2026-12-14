import { Card, CardHeader, PageHeader } from "@/components/ui/primitives";
import { Simulator } from "@/components/simulation/simulator";
import { getPeriodSummary } from "@/lib/data/summary";
import { getScope } from "@/lib/scope";

export default async function SimulationPage() {
  const { filters, brandIds } = await getScope();
  const s = await getPeriodSummary(brandIds, filters.range);
  const per = (v: { value: import("decimal.js").default | null }) => (v.value ? v.value.div(s.days).toNumber() : null);
  // 현재 기간 실제 값으로 초깃값을 채운다 (없는 값은 예시값)
  const visits = per(s.store.visits);
  const spend = per(s.derived.totalAdSpend);
  const initial = {
    dailyAdSpend: Math.round(spend ?? 100000),
    avgCpc: 833,
    clickToVisitPct: 100,
    organicVisits: Math.round(visits !== null ? Math.max(visits - (spend ?? 0) / 833, 0) : 100),
    cvrPct: s.derived.conversionRate.ok ? Number(s.derived.conversionRate.value.toFixed(2)) : 5,
    aov: s.derived.revenuePerPayment.ok ? Math.round(s.derived.revenuePerPayment.value.toNumber()) : 25000,
    costRatePct: 50,
    feePct: 5.63,
    shippingPerOrder: 3500,
    discountPct: 0,
    targetMarginPct: 10,
  };
  return (
    <div className="space-y-4">
      <PageHeader title="광고비 시뮬레이션" desc="숫자를 바꿔 보면서 '광고비를 늘리면 이익이 늘까?'를 미리 계산해요. 처음 값은 선택한 기간의 실제 하루 평균(있는 값만)으로 채웠어요." />
      <Card>
        <CardHeader title="입력값과 시나리오 비교" desc="원가율 · 수수료 · 배송비는 예시값이에요. 우리 상품에 맞게 바꿔 주세요." />
        <div className="p-4">
          <Simulator initial={initial} />
        </div>
      </Card>
    </div>
  );
}
