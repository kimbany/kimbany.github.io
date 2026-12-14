import { DataTable } from "@/components/table/data-table";
import { Badge, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { D } from "@/lib/calc/decimal";
import { activeSources } from "@/lib/data/mode";
import { daysBetween } from "@/lib/data/period";
import { prisma } from "@/lib/db/client";
import { rangeLabel } from "@/lib/format";
import { classifyProduct } from "@/lib/products/grouping";
import { getScope } from "@/lib/scope";

const iso = (d: Date) => d.toISOString().slice(0, 10);

export default async function ProductsPage() {
  const { brandIds, brands } = await getScope();
  const rows = await prisma.periodStat.findMany({ where: { brandId: { in: brandIds }, scope: "PRODUCT_SALES", basis: "TOTAL", source: { in: activeSources() } }, orderBy: { periodStart: "asc" } });
  const campaigns = await prisma.periodStat.findMany({ where: { brandId: { in: brandIds }, scope: "SA_CAMPAIGN", source: { in: activeSources() } } });
  const costCount = await prisma.productCostHistory.count({ where: { option: { product: { brandId: { in: brandIds } } } } });
  const periods = [...new Map(rows.map((r) => [`${iso(r.periodStart)}~${iso(r.periodEnd)}`, { start: iso(r.periodStart), end: iso(r.periodEnd) }])).values()];
  const [pre, post] = periods.slice(-2);

  const table =
    pre && post
      ? [...new Set(rows.map((r) => `${r.brandId}|${r.entityName}`))].map((k) => {
          const [brandId, name] = k.split("|");
          const pick = (p: { start: string; end: string }) => rows.find((r) => r.brandId === brandId && r.entityName === name && iso(r.periodStart) === p.start && iso(r.periodEnd) === p.end);
          const a = pick(pre);
          const b = pick(post);
          const sales = (x: typeof a) => (x ? D((x.metrics as Record<string, string>).sales) : null);
          const preAvg = sales(a)?.div(daysBetween(pre)) ?? null;
          const postAvg = sales(b)?.div(daysBetween(post)) ?? null;
          const group = classifyProduct(name);
          const camp = campaigns.find((c) => c.brandId === brandId && group && c.entityName.includes(group.replace("레드", "")));
          const cm = (camp?.metrics ?? {}) as Record<string, string>;
          return {
            brand: brands.find((x) => x.id === brandId)?.name ?? brandId,
            name,
            group: group ?? "미분류",
            preAvg: preAvg ? Math.round(preAvg.toNumber()) : null,
            postAvg: postAvg ? Math.round(postAvg.toNumber()) : null,
            growth: preAvg && postAvg && preAvg.gt(0) ? postAvg.div(preAvg).minus(1).times(100).toDecimalPlaces(1).toNumber() : null,
            campaign: camp?.entityName ?? "-",
            adSpend: cm.spend ? Number(cm.spend) : null,
            roas: cm.roas ? Number(cm.roas) : null,
            margin: costCount ? "원가 화면 참고" : "원가 미등록",
          };
        })
      : [];

  return (
    <div className="space-y-4">
      <PageHeader title="상품별 성과" desc={pre && post ? `${rangeLabel(pre.start, pre.end)} vs ${rangeLabel(post.start, post.end)} 일평균 비교` : undefined} />
      <EasyNote>
        상품마다 하루 평균 얼마나 팔렸는지 두 기간을 비교해요. 기간 길이가 달라도 공정하게 보려고 <b>하루 평균</b>으로 맞췄어요. 같은 이름의 검색광고 캠페인이 있으면 그 광고비와 ROAS도 옆에 붙였어요. 상품별 진짜 이익은 원가를 등록해야 볼 수 있어요.
      </EasyNote>
      {table.length ? (
        <Card>
          <CardHeader title="상품 목록" right={<Badge tone="info">보고서 기간 집계</Badge>} />
          <DataTable
            tableId="products"
            fileName="상품별성과"
            columns={[
              { key: "brand", label: "브랜드" },
              { key: "name", label: "상품" },
              { key: "group", label: "상품군" },
              { key: "preAvg", label: "이전 일평균", kind: "won" },
              { key: "postAvg", label: "이후 일평균", kind: "won" },
              { key: "growth", label: "증감률", kind: "pct" },
              { key: "campaign", label: "연결 캠페인" },
              { key: "adSpend", label: "캠페인 광고비", kind: "won" },
              { key: "roas", label: "캠페인 ROAS", kind: "roas" },
              { key: "margin", label: "이익", kind: "text" },
            ]}
            rows={table}
          />
        </Card>
      ) : (
        <Empty title="상품별 판매 데이터가 없어요" desc="커머스 API 를 연결하거나 상품별 매출 보고서를 올리면 보여요." />
      )}
      <Card>
        <CardHeader title="아직 못 보는 것" />
        <ul className="list-disc space-y-1 p-4 pl-8 text-[13px] text-muted">
          <li>옵션별 판매 · 재고 · 품절 여부 — 커머스 API 연결 필요</li>
          <li>상품별 취소 · 환불 — 커머스 API 주문 조회 필요</li>
          <li>광고 소재와 상품의 정확한 연결 — 지금은 캠페인 이름으로 추정해요</li>
        </ul>
      </Card>
    </div>
  );
}
