import { DataTable } from "@/components/table/data-table";
import { Badge, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { type Calc, D, changeRate, div, pct } from "@/lib/calc/decimal";
import { activeSources } from "@/lib/data/mode";
import { daysBetween } from "@/lib/data/period";
import { prisma } from "@/lib/db/client";
import { rangeLabel } from "@/lib/format";
import { classifyProduct } from "@/lib/products/grouping";
import { getScope } from "@/lib/scope";
import { aggregateByProduct } from "@/lib/sync/commerce-aggregate";

const iso = (d: Date) => d.toISOString().slice(0, 10);

const num = (c: Calc, dp = 0) => (c.ok ? c.value.toDecimalPlaces(dp).toNumber() : null);

/** 커머스 API 로 받은 상품주문으로 상품별 표를 만든다 (선택한 기간 vs 비교 기간) */
async function fromOrders(brandIds: string[], brands: { id: string; name: string }[], range: { start: string; end: string }, compare: { start: string; end: string } | null) {
  const load = (r: { start: string; end: string }) =>
    prisma.commerceProductOrder.findMany({ where: { brandId: { in: brandIds }, orderDay: { gte: new Date(r.start), lte: new Date(r.end) } } });
  const [cur, prev, ads] = await Promise.all([
    load(range),
    compare ? load(compare) : Promise.resolve([]),
    prisma.adDailyStat.findMany({
      where: { brandId: { in: brandIds }, level: "campaign", breakdown: "", statDate: { gte: new Date(range.start), lte: new Date(range.end) }, source: { in: activeSources() } },
    }),
  ]);
  if (!cur.length) return null;
  const rowsOf = (list: typeof cur, brandId: string) =>
    aggregateByProduct(list.filter((o) => o.brandId === brandId).map((o) => ({ ...o, totalPayment: o.totalPayment === null ? null : o.totalPayment.toString() })));

  // 캠페인별 광고비 · 전환매출 합계 (선택한 기간)
  const camp = new Map<string, { brandId: string; name: string; platform: string; spend: ReturnType<typeof D>; rev: ReturnType<typeof D> }>();
  for (const a of ads) {
    const k = `${a.brandId}|${a.platform}|${a.entityName}`;
    const c = camp.get(k) ?? { brandId: a.brandId, name: a.entityName, platform: a.platform, spend: D(0), rev: D(0) };
    c.spend = c.spend.plus(D(a.spend));
    c.rev = c.rev.plus(D(a.conversionRevenue));
    camp.set(k, c);
  }

  const days = daysBetween(range);
  const pdays = compare ? daysBetween(compare) : 0;
  return brandIds.flatMap((brandId) => {
    const now = rowsOf(cur, brandId);
    const before = rowsOf(prev, brandId);
    return [...now].map(([name, v]) => {
      const b = before.get(name);
      const group = classifyProduct(name);
      const key = group?.replace("레드", "");
      const c = key ? [...camp.values()].find((x) => x.brandId === brandId && x.name.includes(key)) : undefined;
      const postAvg = div(v.net, days);
      const preAvg = b && pdays ? div(b.net, pdays) : null;
      return {
        brand: brands.find((x) => x.id === brandId)?.name ?? brandId,
        name,
        group: group ?? "미분류",
        net: v.net.toNumber(),
        payments: v.payments,
        quantity: v.quantity,
        refund: v.refund.toNumber(),
        refundRate: num(pct(v.refund, v.gross), 1),
        postAvg: num(postAvg),
        preAvg: preAvg ? num(preAvg) : null,
        growth: preAvg && preAvg.ok && postAvg.ok ? num(changeRate(postAvg.value, preAvg.value), 1) : null,
        campaign: c ? `${c.platform === "NAVER_SA" ? "검색" : c.platform === "META" ? "메타" : "GFA"} · ${c.name}` : "-",
        adSpend: c ? c.spend.toNumber() : null,
        roas: c ? num(pct(c.rev, c.spend)) : null,
      };
    });
  }).sort((a, b) => b.net - a.net);
}

export default async function ProductsPage() {
  const { brandIds, brands, filters } = await getScope();
  const live = await fromOrders(brandIds, brands, filters.range, filters.compareRange);
  if (live) {
    const costCount = await prisma.productCostHistory.count({ where: { option: { product: { brandId: { in: brandIds } } } } });
    return (
      <div className="space-y-4">
        <PageHeader
          title="상품별 성과"
          desc={`${rangeLabel(filters.range.start, filters.range.end)}${filters.compareRange ? ` vs ${rangeLabel(filters.compareRange.start, filters.compareRange.end)}` : ""} · 스마트스토어 주문 기준`}
        />
        <EasyNote>
          스마트스토어 주문을 상품마다 모았어요. <b>순매출</b>은 결제금액에서 취소 · 반품을 뺀 돈이에요. 기간 길이가 달라도 공정하게 보려고 비교는 <b>하루 평균</b>으로 맞췄어요.
          상품 이름이 들어간 광고 캠페인이 있으면 그 광고비와 ROAS를 옆에 붙였지만, 이름으로 짐작한 것이라 정확한 연결은 아니에요.
          {costCount ? "" : " 상품별 진짜 이익은 상품 원가 관리에서 원가를 등록하면 볼 수 있어요."}
        </EasyNote>
        <Card>
          <CardHeader title="상품 목록" right={<Badge tone="info">주문 실측 · 최근 7일은 취소가 더 생길 수 있어요</Badge>} />
          <DataTable
            tableId="products-live"
            fileName="상품별성과"
            columns={[
              { key: "brand", label: "브랜드" },
              { key: "name", label: "상품" },
              { key: "group", label: "상품군" },
              { key: "net", label: "순매출", kind: "won" },
              { key: "payments", label: "결제건수", kind: "num" },
              { key: "quantity", label: "판매수량", kind: "num" },
              { key: "refund", label: "취소 · 반품 금액", kind: "won" },
              { key: "refundRate", label: "취소율", kind: "pct" },
              { key: "preAvg", label: "비교 기간 일평균", kind: "won" },
              { key: "postAvg", label: "이번 기간 일평균", kind: "won" },
              { key: "growth", label: "증감률", kind: "pct" },
              { key: "campaign", label: "이름이 비슷한 캠페인" },
              { key: "adSpend", label: "캠페인 광고비", kind: "won" },
              { key: "roas", label: "캠페인 ROAS", kind: "roas" },
            ]}
            rows={live}
          />
        </Card>
        <Card>
          <CardHeader title="아직 못 보는 것" />
          <ul className="list-disc space-y-1 p-4 pl-8 text-[13px] text-muted">
            <li>재고 · 품절 여부 — 지금은 주문만 가져와요</li>
            <li>광고와 상품의 정확한 연결 — 지금은 캠페인 이름으로 짐작해요</li>
            <li>상품별 이익 — 원가를 등록해야 계산돼요</li>
          </ul>
        </Card>
      </div>
    );
  }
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
