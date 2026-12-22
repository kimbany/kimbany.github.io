import Link from "next/link";
import { AlertTriangle, ArrowRight } from "lucide-react";
import { Kpi } from "@/components/common/kpi";
import { TrendChart } from "@/components/charts/trend-chart";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { dailyAverageGrowth } from "@/lib/calc/event";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import { calcVal, changeOf, type Fmt, fmtValue } from "@/lib/data/kpi";
import { getMarkers } from "@/lib/data/markers";
import { type MetricValue, getPeriodSummary } from "@/lib/data/summary";
import { percent, rangeLabel, times, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

const SRC = { daily: "일별 실측", period: "보고서 기간 집계" } as const;

export default async function DashboardPage() {
  const { filters, brands, brandIds } = await getScope();
  const [cur, prev, markers] = await Promise.all([
    getPeriodSummary(brandIds, filters.range),
    filters.compareRange ? getPeriodSummary(brandIds, filters.compareRange) : null,
    getMarkers(brandIds, filters.range),
  ]);

  const mv = (m: MetricValue, pm: MetricValue | undefined, label: string, term: string, fmt: Fmt, extra: { note?: string; href?: string } = {}) => ({
    label,
    term,
    value: fmtValue(m.value, fmt),
    compareValue: pm && pm.value !== null ? fmtValue(pm.value, fmt) : undefined,
    change: pm ? changeOf(m.value, pm.value, fmt, term) : null,
    source: m.source ? SRC[m.source] : undefined,
    ...extra,
  });
  const cv = (c: import("@/lib/calc/decimal").Calc, pc: import("@/lib/calc/decimal").Calc | undefined, label: string, term: string, fmt: Fmt, note?: string) => ({
    label,
    term,
    value: c.ok ? fmtValue(c.value, fmt) : c.reason === "missing" ? "데이터 없음" : "계산 불가",
    compareValue: pc && pc.ok ? fmtValue(pc.value, fmt) : undefined,
    change: pc ? changeOf(calcVal(c), calcVal(pc), fmt, term) : null,
    note,
  });

  // '데이터 없음'일 때 왜 없는지 쉬운 말로 알려 준다 (값이 있으면 안내를 붙이지 않음)
  const why = (m: { value: unknown } | { ok: boolean }, text: string) => ("ok" in m ? !m.ok : m.value === null) ? text : undefined;
  const miss = cur.derived.adMissing;
  const adWhy = miss.length
    ? `${miss.join(" · ")} 광고비가 없어 합계를 못 내요.${miss.includes("GFA") ? " GFA 보고서는 데이터 관리에서 올려 주세요." : ""}${miss.includes("메타 광고") ? " 메타는 설정에서 메타 광고 API 를 연결해 주세요." : ""} 이 브랜드가 하지 않는 광고라면 설정 › 브랜드에서 빼 주세요`
    : "광고 데이터가 없어요. 설정에서 광고 API 를 연결하거나 보고서를 올려 주세요";
  // 올린 파일이 기간 일부만 덮으면 어느 날이 빠졌는지 알려 준다 (오늘 · 날짜 빠짐)
  const gapWhy = (k: "visits" | "orderCount", none: string) => {
    const miss = cur.storeMissingDays[k];
    if (!miss.length || miss.length === cur.days) return none;
    const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
    const list = miss.length > 3 ? `${md(miss[0])} 등 ${miss.length}일` : miss.map(md).join(", ");
    const today = filters.today;
    const todayOnly = miss.length === 1 && miss[0] === today;
    return todayOnly
      ? `오늘(${md(today)}) 숫자는 아직 통계에 없어 기간 합계를 못 내요. 위에서 기간을 '지난 7일'처럼 어제까지로 바꿔 보세요`
      : `${list}의 숫자가 없어 기간 합계를 못 내요. 그 날짜가 들어간 통계 파일을 올려 주세요`;
  };
  const visitWhy = gapWhy("visits", "방문수는 API 로 오지 않아요. 스마트스토어 통계 파일을 데이터 관리에서 올려 주세요");
  const orderWhy = gapWhy("orderCount", "주문건수는 스마트스토어 주문을 가져오면 매시 자동으로 채워져요. 막 연결했다면 다음 수집을 기다려 주세요");

  const kpis = [
    mv(cur.store.grossSales, prev?.store.grossSales, "총매출", "grossSales", "won", { href: "/sales" }),
    mv(cur.store.netSales, prev?.store.netSales, "순매출", "netSales", "won", { href: "/sales" }),
    mv(cur.derived.totalAdSpend, prev?.derived.totalAdSpend, "총 광고비", "adSpend", "won", { href: "/ads", note: why(cur.derived.totalAdSpend, adWhy) }),
    {
      label: "광고비 뺀 매출",
      term: "netAfterAdSpend",
      value: cur.derived.netAfterAdSpend ? won(cur.derived.netAfterAdSpend) : "데이터 없음",
      note: cur.derived.netAfterAdSpend ? "원가 빼기 전" : adWhy,
      href: "/profitability",
    },
    cv(cur.derived.adCostRatio, prev?.derived.adCostRatio, "매출 대비 광고비", "adCostRatio", "pct", why(cur.derived.adCostRatio, adWhy)),
    cv(cur.derived.mer, prev?.derived.mer, "MER (실매출 ÷ 광고비)", "mer", "times", why(cur.derived.mer, adWhy)),
    cv(cur.derived.platformRoas, prev?.derived.platformRoas, "광고 플랫폼 ROAS", "roas", "pct", why(cur.derived.platformRoas, adWhy) ?? "SA+GFA 단순합 기준"),
    cv(cur.derived.conversionRate, prev?.derived.conversionRate, "구매전환율", "cvr", "pct", why(cur.derived.conversionRate, visitWhy)),
    mv(cur.store.visits, prev?.store.visits, "방문수", "visits", "count", { note: why(cur.store.visits, visitWhy) }),
    mv(cur.store.paymentCount, prev?.store.paymentCount, "상품결제건수", "paymentCount", "count"),
    cv(cur.derived.revenuePerPayment, prev?.derived.revenuePerPayment, "건당 매출", "revenuePerPayment", "won"),
    mv(cur.store.sellerDiscount, prev?.store.sellerDiscount, "판매자 부담 할인", "sellerDiscount", "won"),
    { label: "예상 영업 기여이익", term: "contribution", value: "원가 미등록", note: "원가를 등록하면 계산돼요", href: "/costs" },
    mv(cur.store.orderCount, prev?.store.orderCount, "주문건수", "orderCount", "count", { note: why(cur.store.orderCount, orderWhy) }),
    mv(cur.store.refundAmount, prev?.store.refundAmount, "취소 · 환불 금액", "netSales", "won", { note: why(cur.store.refundAmount, "커머스 API 를 연결하거나 통계 파일을 올려 주세요") }),
  ];

  const adOverSales =
    cur.derived.adRevenueSimpleSum.value && cur.store.grossSales.value && cur.derived.adRevenueSimpleSum.value.gt(cur.store.grossSales.value);

  // 긴급 확인 항목 · 상품 움직임 (브랜드별 이벤트 데이터가 있으면)
  const facts = (await Promise.all(brandIds.map((b) => loadVerificationFacts(b, undefined, filters.range)))).filter((f): f is NonNullable<typeof f> => f !== null);
  const watch = facts.flatMap((f) => verifyAgencyReport("", f).mustWatch.map((w) => ({ ...w, brand: f.brandName })));
  const movers = facts
    .flatMap((f) =>
      f.products.map((p) => ({
        brand: f.brandName,
        name: p.name,
        pre: p.preTotal / p.preDays,
        post: p.postTotal / p.postDays,
        growth: dailyAverageGrowth(p.preTotal, p.preDays, p.postTotal, p.postDays),
      })),
    )
    .sort((a, b) => b.post - b.pre - (a.post - a.pre));

  const brandRows = await Promise.all(
    brands.filter((b) => brandIds.includes(b.id)).map(async (b) => ({ b, s: await getPeriodSummary([b.id], filters.range) })),
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title="통합 대시보드"
        desc={`${rangeLabel(filters.range.start, filters.range.end)} · ${filters.brand === "all" ? "전체 브랜드" : (brands.find((b) => b.id === filters.brand)?.name ?? "")}${
          cur.lastCollectedAt ? ` · 최종 업데이트 ${new Date(cur.lastCollectedAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}` : ""
        }`}
        right={
          <div className="flex flex-wrap gap-1.5">
            {cur.missingBrandIds.length ? (
              <Badge tone="neutral">
                {cur.missingBrandIds.map((id) => brands.find((b) => b.id === id)?.name).join(", ")} 데이터 없음 — 나머지 브랜드만 합산
              </Badge>
            ) : null}
            {cur.usedDemo ? <Badge tone="warn">데모 데이터 포함</Badge> : null}
          </div>
        }
      />

      {cur.derived.adCostRatio.ok && (
        <EasyNote>
          이 기간 순매출 {won(cur.store.netSales.value)} 중 광고비가 {won(cur.derived.totalAdSpend.value)}({percent(cur.derived.adCostRatio.value)})예요. 광고비 1만원당 실제 매출은{" "}
          {cur.derived.mer.ok ? times(cur.derived.mer.value) : "-"}만큼 나왔어요.
          {adOverSales ? " 광고 쪽이 말하는 매출(SA+GFA 합계)이 실제 가게 매출보다 커서, 광고 성과가 부풀려져 보일 수 있어요." : ""} 상품 원가 · 포장 · 택배비를 등록하면 진짜 남는 돈까지 계산해 드려요.
        </EasyNote>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5" data-testid="kpi-grid">
        {kpis.map((k) => (
          <Kpi key={k.label} {...k} spark={k.label === "총매출" ? cur.series.map((s) => s.grossSales) : undefined} />
        ))}
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="매출 · 광고비 추이" desc="지표를 눌러 켜고 끌 수 있어요" />
          <div className="p-4">
            <TrendChart
              data={cur.series}
              markers={markers}
              series={[
                { key: "grossSales", label: "총매출", color: "#2563EB" },
                { key: "adSpend", label: "광고비", color: "#DC2626", kind: "bar" },
                { key: "netSales", label: "순매출", color: "#15803D" },
                { key: "visits", label: "방문수", color: "#737B87" },
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="긴급 확인 항목" desc="돈이 새는 곳부터" right={<AlertTriangle className="h-4 w-4 text-warn" />} />
          <ul className="divide-y divide-line">
            {watch.length === 0 ? <li className="p-4 text-[13px] text-muted">지금은 확인할 항목이 없어요.</li> : null}
            {watch.slice(0, 5).map((w) => (
              <li key={w.brand + w.title} className="p-3.5">
                <p className="text-[13px] font-semibold">
                  {w.title} <span className="font-normal text-muted">· {w.brand}</span>
                </p>
                <p className="mt-0.5 text-[12px] leading-relaxed text-muted">{w.easy}</p>
                {w.impactLabel ? <Badge tone="bad" className="mt-1">{w.impactLabel}</Badge> : null}
              </li>
            ))}
          </ul>
          <Link href="/agency" className="flex items-center gap-1 border-t border-line px-4 py-2.5 text-[12px] text-primary">
            대행사 보고서와 비교해 보기 <ArrowRight className="h-3 w-3" />
          </Link>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="상품별 매출 변화 (행사 전후 하루 평균)" desc="많이 늘어난 순 · 실제 판매금액 기준" />
          <table className="w-full text-[13px]">
            <thead className="text-[12px] text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-2 text-left font-medium">상품</th>
                <th className="px-2 py-2 text-right font-medium">전</th>
                <th className="px-2 py-2 text-right font-medium">후</th>
                <th className="px-4 py-2 text-right font-medium">변화</th>
              </tr>
            </thead>
            <tbody>
              {movers.map((m) => (
                <tr key={m.brand + m.name} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">
                    <Link href="/products" className="hover:underline">
                      {m.name}
                    </Link>
                  </td>
                  <td className="px-2 py-2 text-right">{won(m.pre)}</td>
                  <td className="px-2 py-2 text-right">{won(m.post)}</td>
                  <td className={`px-4 py-2 text-right ${m.post >= m.pre ? "text-good" : "text-bad"}`}>
                    {m.growth.ok ? percent(m.growth.value, 1, true) : m.pre === 0 ? "신규 판매" : "-"}
                  </td>
                </tr>
              ))}
              {movers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-muted">
                    상품별 판매 데이터가 없어요. 데이터 관리에서 업로드하거나 스마트스토어 API 를 연결하세요.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </Card>

        <Card>
          <CardHeader title="브랜드별 비교" desc={rangeLabel(filters.range.start, filters.range.end)} />
          <table className="w-full text-[13px]">
            <thead className="text-[12px] text-muted">
              <tr className="border-b border-line">
                <th className="px-4 py-2 text-left font-medium">브랜드</th>
                <th className="px-2 py-2 text-right font-medium">총매출</th>
                <th className="px-2 py-2 text-right font-medium">광고비</th>
                <th className="px-2 py-2 text-right font-medium">광고비율</th>
                <th className="px-4 py-2 text-right font-medium">MER</th>
              </tr>
            </thead>
            <tbody>
              {brandRows.map(({ b, s }) => (
                <tr key={b.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-2">
                    <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: b.color }} />
                    {b.name}
                  </td>
                  <td className="px-2 py-2 text-right">{fmtValue(s.store.grossSales.value, "won")}</td>
                  <td className="px-2 py-2 text-right">{fmtValue(s.derived.totalAdSpend.value, "won")}</td>
                  <td className="px-2 py-2 text-right">{s.derived.adCostRatio.ok ? percent(s.derived.adCostRatio.value) : "-"}</td>
                  <td className="px-4 py-2 text-right">{s.derived.mer.ok ? times(s.derived.mer.value) : "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="px-4 py-2 text-[11px] text-muted">데이터가 없는 브랜드는 &quot;데이터 없음&quot;으로 표시돼요. 몽프루이는 아직 연결된 데이터가 없어요.</p>
        </Card>
      </div>
    </div>
  );
}
