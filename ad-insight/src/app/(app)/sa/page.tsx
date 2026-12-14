import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { DataTable, type Row } from "@/components/table/data-table";
import { adviseCampaign } from "@/lib/analysis/campaign-advice";
import { campaignsBelowRoas } from "@/lib/calc/event";
import { breakEvenRoas } from "@/lib/calc/metrics";
import { loadCampaignPerf } from "@/lib/data/event-facts";
import { percent, rangeLabel, won } from "@/lib/format";
import { getScope } from "@/lib/scope";
import { prisma } from "@/lib/db/client";

export default async function SaPage() {
  const { filters, brands, brandIds } = await getScope();
  const rows: Row[] = [];
  const be = breakEvenRoas(0.3);
  const beV = be.ok ? be.value.toNumber() : null;
  for (const b of brands.filter((x) => brandIds.includes(x.id))) {
    const list = await loadCampaignPerf(b.id, filters.range.start, filters.range.end);
    for (const c of list) {
      const a = adviseCampaign({ spend: Number(c.spend), roas: Number(c.roas), breakEvenRoas: beV });
      rows.push({
        brand: b.name,
        status: c.status ?? "ON",
        name: c.name,
        spend: Number(c.spend),
        roas: Number(c.roas),
        revenue: Math.round((Number(c.spend) * Number(c.roas)) / 100),
        breakEvenRoas: beV,
        grade: a.grade,
        easy: a.easy,
        action: a.action,
      });
    }
  }
  const below = campaignsBelowRoas(rows.map((r) => ({ name: String(r.name), spend: Number(r.spend), roas: Number(r.roas) })));
  const accounts = await prisma.adAccount.count({ where: { brandId: { in: brandIds }, platform: "NAVER_SA" } });

  return (
    <div className="space-y-4">
      <PageHeader title="검색광고 SA" desc={`캠페인별 성과 · ${rangeLabel(filters.range.start, filters.range.end)}`} right={accounts ? <Badge tone="good">API 연결됨</Badge> : <Badge>API 미연결 · 보고서 집계값</Badge>} />
      {rows.length ? (
        <EasyNote>
          캠페인 {rows.length}개 중 {below.campaigns.length}개가 광고비보다 덜 팔고 있어요(광고비 합계 {won(below.spendSum)}). 표의 &quot;손익분기 ROAS&quot;는 원가 미등록이라 이익률 30% 예시({percent(beV, 0)})로
          계산했어요. ROAS가 이보다 낮으면 원가까지 빼면 손해일 수 있어요.
        </EasyNote>
      ) : null}
      <Card>
        <CardHeader title="캠페인" desc="머리글을 눌러 정렬 · 컬럼 숨기기 · 엑셀 다운로드. 기간 중 꺼진(OFF) 캠페인도 광고비가 있으면 포함돼요." />
        <DataTable
          tableId="sa-campaigns"
          fileName={`검색광고_캠페인_${filters.range.start}_${filters.range.end}`}
          rows={rows}
          columns={[
            { key: "status", label: "상태", kind: "status" },
            { key: "brand", label: "브랜드" },
            { key: "name", label: "캠페인" },
            { key: "spend", label: "광고비", kind: "won" },
            { key: "revenue", label: "전환매출(역산)", kind: "won" },
            { key: "roas", label: "ROAS", kind: "roas" },
            { key: "breakEvenRoas", label: "손익분기 ROAS(예시)", kind: "pct0" },
            { key: "grade", label: "AI 평가" },
            { key: "easy", label: "쉽게 말하면", kind: "verdict" },
            { key: "action", label: "권장 조치", kind: "verdict" },
          ]}
        />
        <p className="border-t border-line px-4 py-2 text-[11px] text-muted">
          전환매출(역산) = 광고비 × ROAS — 보고서에 ROAS만 있을 때 참고용. 노출 · 클릭 · CPC · 일예산 · 키워드 · 실제 검색어 탭은 검색광고 API 연결 후 채워져요. 권장 조치는 추천일 뿐, 이 앱은 광고 설정을 바꾸지 않아요.
        </p>
      </Card>
    </div>
  );
}
