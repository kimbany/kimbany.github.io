import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { ProfitCalculator } from "@/components/costs/profit-calculator";
import { DataTable, type Row } from "@/components/table/data-table";
import { pickCostAt } from "@/lib/calc/cost-history";
import { adThresholds, unitEconomics } from "@/lib/calc/unit-economics";
import { prisma } from "@/lib/db/client";
import { getScope } from "@/lib/scope";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

export default async function ProfitabilityPage() {
  const { brandIds, filters } = await getScope();
  const options = await prisma.productOption.findMany({
    where: { product: { brandId: { in: brandIds } } },
    include: { product: { include: { brand: true } }, costs: true },
  });
  const brands = await prisma.brand.findMany({ where: { id: { in: brandIds } } });
  const rows: Row[] = [];
  let missing = 0;
  for (const o of options) {
    const cost = pickCostAt(
      o.costs.map((c) => ({ ...c, validFrom: iso(c.validFrom)!, validTo: iso(c.validTo) })),
      filters.today,
    );
    const brand = brands.find((b) => b.id === o.product.brandId)!;
    if (!cost) {
      missing++;
      rows.push({ product: o.product.name, option: o.name, brand: brand.name, status: "원가 미등록" });
      continue;
    }
    const u = unitEconomics(cost);
    if (!u) continue;
    const t = adThresholds(u, { targetMarginRate: brand.targetMarginRate ?? 0, agencyFeeRate: brand.agencyFeeRate ?? 0, expectedCvrRate: 0.05 });
    const v = (c: { ok: boolean; value?: { toNumber(): number } }) => (c.ok && c.value ? c.value.toNumber() : null);
    rows.push({
      product: o.product.name,
      option: o.name,
      brand: brand.name,
      salePrice: Number(cost.salePrice),
      contribution: u.contribution.toNumber(),
      margin: u.marginRate.ok ? u.marginRate.value.times(100).toNumber() : null,
      breakEvenRoas: v(t.breakEvenRoas),
      targetRoas: v(t.targetRoas),
      maxCpa: v(t.maxCpa),
      maxCpc: v(t.maxCpc),
      status: u.missing.length ? `미등록: ${u.missing.join(", ")}` : cost.isActual ? "실제 비용" : "추정 비용",
    });
  }
  return (
    <div className="space-y-4">
      <PageHeader title="수익성 분석" desc="상품 1개를 팔면 얼마가 남는지, ROAS가 몇 % 넘어야 광고해도 이익인지 계산해요." right={missing ? <Badge tone="warn">원가 미등록 {missing}개</Badge> : null} />
      <Card>
        <CardHeader title="즉석 손익 계산기" desc="기획서 예시: 시나노골드 2kg 24,900원 · 공헌이익률 약 30% · 현재 ROAS 167%" />
        <div className="p-4">
          <ProfitCalculator />
        </div>
      </Card>
      <EasyNote>
        손익분기 ROAS = 이 숫자보다 ROAS가 높아야 광고로 판 게 이익이에요. 과일은 원가 · 택배비 비중이 커서 손익분기 ROAS가 300%를 넘는 경우가 많아요. 그래서 광고 화면에서 ROAS 200%가 &quot;좋다&quot;고 해도 실제로는 손해일 수 있어요.
      </EasyNote>
      <Card>
        <CardHeader title="상품 · 옵션별 광고 기준선" desc="오늘 적용되는 원가 기준 · 예상 구매전환율 5% 가정 (설정에서 변경 예정)" />
        <DataTable
          tableId="profitability"
          fileName="상품별_수익성"
          rows={rows}
          columns={[
            { key: "brand", label: "브랜드" },
            { key: "product", label: "상품" },
            { key: "option", label: "옵션" },
            { key: "salePrice", label: "판매가", kind: "won" },
            { key: "contribution", label: "1개당 공헌이익", kind: "won" },
            { key: "margin", label: "공헌이익률", kind: "pct" },
            { key: "breakEvenRoas", label: "손익분기 ROAS", kind: "pct" },
            { key: "targetRoas", label: "목표이익 ROAS", kind: "pct" },
            { key: "maxCpa", label: "허용 최대 CPA", kind: "won" },
            { key: "maxCpc", label: "허용 최대 CPC", kind: "won" },
            { key: "status", label: "원가 상태" },
          ]}
        />
      </Card>
    </div>
  );
}
