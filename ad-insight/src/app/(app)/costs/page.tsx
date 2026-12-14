import { Badge, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { CostForm, ProductForm } from "@/components/costs/cost-forms";
import { prisma } from "@/lib/db/client";
import { percent, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "계속");

export default async function CostsPage() {
  const { brands, brandIds, filters } = await getScope();
  const products = await prisma.product.findMany({
    where: { brandId: { in: brandIds } },
    include: { brand: true, group: true, options: { include: { costs: { orderBy: { validFrom: "desc" } } } } },
    orderBy: [{ brandId: "asc" }, { name: "asc" }],
  });
  return (
    <div className="space-y-4">
      <PageHeader title="상품 원가 관리" desc="상품 · 옵션별 판매가와 원가를 날짜별로 기록해요. 과일 매입가가 바뀌면 새 줄을 추가하세요 — 예전 원가는 지워지지 않아요." />
      <EasyNote>
        원가를 넣어야 &quot;광고비를 빼고 진짜 얼마 남는지&quot;, &quot;ROAS가 몇 % 넘어야 이익인지(손익분기 ROAS)&quot;를 계산할 수 있어요. 모르는 칸은 비워 두면 0원으로 계산하고, 화면에 &quot;미등록&quot;이라고 표시해요.
      </EasyNote>
      <Card>
        <CardHeader title="상품 추가" desc="상품명으로 상품군(블루베리 · 시나노골드 …)을 자동 분류해요" />
        <div className="p-4">
          <ProductForm brands={brands.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name }))} />
        </div>
      </Card>
      {products.length === 0 ? (
        <Card>
          <Empty title="등록된 상품이 없어요" desc="위에서 상품을 추가하거나, 스마트스토어 API 를 연결하면 상품이 자동으로 들어와요." />
        </Card>
      ) : null}
      {products.map((p) => (
        <Card key={p.id}>
          <CardHeader
            title={
              <span className="flex items-center gap-2">
                {p.name} <Badge>{p.brand.name}</Badge> {p.group ? <Badge tone="info">상품군: {p.group.name}</Badge> : <Badge>상품군 미분류</Badge>}
                {p.source === "DEMO" ? <Badge tone="warn">데모</Badge> : null}
              </span>
            }
          />
          {p.options.length === 0 ? <p className="p-4 text-[13px] text-muted">옵션이 없어요. 위 &quot;상품 추가&quot;에서 같은 상품명 + 옵션을 넣으면 추가돼요.</p> : null}
          {p.options.map((o) => (
            <div key={o.id} className="border-t border-line p-4">
              <p className="mb-2 text-[13px] font-semibold">옵션: {o.name}</p>
              {o.costs.length ? (
                <div className="mb-3 overflow-x-auto">
                  <table className="w-full text-[12px]">
                    <thead className="text-muted">
                      <tr className="border-b border-line">
                        <th className="px-2 py-1 text-left font-medium">적용 기간</th>
                        <th className="px-2 py-1 text-right font-medium">판매가</th>
                        <th className="px-2 py-1 text-right font-medium">매입원가</th>
                        <th className="px-2 py-1 text-right font-medium">배송비</th>
                        <th className="px-2 py-1 text-right font-medium">포장 합계</th>
                        <th className="px-2 py-1 text-right font-medium">수수료</th>
                        <th className="px-2 py-1 text-left font-medium">구분</th>
                      </tr>
                    </thead>
                    <tbody>
                      {o.costs.map((c) => (
                        <tr key={c.id} className="border-b border-line last:border-0">
                          <td className="px-2 py-1">{iso(c.validFrom)} ~ {iso(c.validTo)}</td>
                          <td className="px-2 py-1 text-right">{won(c.salePrice)}</td>
                          <td className="px-2 py-1 text-right">{c.purchaseCost === null ? <Badge>미등록</Badge> : won(c.purchaseCost)}</td>
                          <td className="px-2 py-1 text-right">{c.shippingCost === null ? <Badge>미등록</Badge> : won(c.shippingCost)}</td>
                          <td className="px-2 py-1 text-right">{won(Number(c.boxCost ?? 0) + Number(c.packagingCost ?? 0) + Number(c.icePackCost ?? 0) + Number(c.cushionCost ?? 0))}</td>
                          <td className="px-2 py-1 text-right">{c.feesAlreadyInSettlement ? "정산 반영" : percent((Number(c.platformFeeRate ?? 0) + Number(c.paymentFeeRate ?? 0)) * 100, 2)}</td>
                          <td className="px-2 py-1">{c.isActual ? <Badge tone="good">실제</Badge> : <Badge>추정</Badge>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              <details>
                <summary className="cursor-pointer text-[12px] text-primary">새 원가 기록 추가</summary>
                <div className="mt-2">
                  <CostForm optionId={o.id} today={filters.today} />
                </div>
              </details>
            </div>
          ))}
        </Card>
      ))}
    </div>
  );
}
