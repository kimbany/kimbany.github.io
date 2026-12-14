import { PlannedPage } from "@/components/common/planned";
import { Card, CardHeader } from "@/components/ui/primitives";
import { getPeriodSummary } from "@/lib/data/summary";
import { percent, rangeLabel, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

export default async function GfaPage() {
  const { filters, brandIds } = await getScope();
  const s = await getPeriodSummary(brandIds, filters.range);
  return (
    <PlannedPage
      title="디스플레이 광고 (GFA)"
      easy={<>GFA 는 네이버 곳곳에 그림 · 영상으로 나오는 광고예요. 광고를 <b>보기만 하고</b> 나중에 산 주문도 광고 성과로 셀 수 있어서 ROAS 가 높게 나오기 쉬워요. GFA API 는 네이버 공식 대행사만 승인받아 쓸 수 있어서, 보통은 GFA 화면에서 받은 보고서를 올려 주시면 돼요.</>}
      will={["캠페인 · 광고그룹 · 소재별 광고비 · 노출 · 클릭 · 전환", "클릭 후 구매 vs 보기만 하고 구매 구분 (보고서에 있을 때)", "타겟 · 지면별 성과", "실제 스토어 매출과 비교"]}
      needs={[{ text: "GFA 캠페인 일별 보고서 업로드 (데이터 관리)", href: "/data" }, { text: "또는 GFA API — 네이버 공식 대행사 승인 후 사용 가능" }]}
    >
      <Card>
        <CardHeader title={`지금 있는 GFA 숫자 · ${rangeLabel(filters.range.start, filters.range.end)}`} />
        <dl className="grid grid-cols-2 gap-3 p-4 text-[13px] sm:grid-cols-4">
          <div><dt className="text-muted">광고비</dt><dd className="num font-medium">{s.gfa.spend.value ? won(s.gfa.spend.value) : "데이터 없음"}</dd></div>
          <div><dt className="text-muted">GFA 전환매출</dt><dd className="num font-medium">{s.gfa.conversionRevenue.value ? won(s.gfa.conversionRevenue.value) : "데이터 없음"}</dd></div>
          <div><dt className="text-muted">GFA ROAS</dt><dd className="num font-medium">{s.derived.gfaRoas.ok ? percent(s.derived.gfaRoas.value, 0) : "데이터 없음"}</dd></div>
          <div><dt className="text-muted">참고</dt><dd className="text-[12px]">조회 후 구매 포함 가능</dd></div>
        </dl>
      </Card>
    </PlannedPage>
  );
}
