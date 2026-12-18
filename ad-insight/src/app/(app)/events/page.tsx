import { Badge, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { DeleteEvent } from "@/components/events/delete-event";
import { EventForm } from "@/components/events/event-form";
import { diagnoseEvent } from "@/lib/analysis/event-diagnosis";
import type { Calc } from "@/lib/calc/decimal";
import { dailyAverageGrowth } from "@/lib/calc/event";
import { prisma } from "@/lib/db/client";
import { effectiveWindow, eventDataGaps, loadVerificationFacts, type EventWindow } from "@/lib/data/event-facts";
import { addDays, daysBetween, seoulToday } from "@/lib/data/period";
import { optionComparison } from "@/lib/data/option-compare";
import { activeSources } from "@/lib/data/mode";
import { percent, pp, rangeLabel, times, won } from "@/lib/format";
import { getScope } from "@/lib/scope";

const CONF_TONE = { "확인된 사실": "good", 추정: "info", 가설: "warn", "데이터 부족": "neutral" } as const;
const v = (c: Calc) => (c.ok ? c.value.toNumber() : null);

export default async function EventsPage({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { brands, brandIds } = await getScope();
  const { id } = await searchParams;
  const promos = await prisma.promotion.findMany({
    where: { brandId: { in: brandIds }, source: { in: activeSources() } },
    include: { brand: true },
    orderBy: { startDate: "desc" },
  });
  const selected = promos.find((p) => p.id === id) ?? promos[0];
  const facts = selected ? await loadVerificationFacts(selected.brandId, selected.comparison as Partial<EventWindow>) : null;
  const c = facts?.comparison ?? null;
  const win = selected ? (selected.comparison as unknown as EventWindow) : null;
  const eff = win?.preStart ? effectiveWindow(win) : null;
  const gaps = selected && win?.preStart && !c ? await eventDataGaps(selected.brandId, win) : null;
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
  const dayList = (xs: string[]) => (xs.length > 5 ? `${xs.slice(0, 5).map(md).join(", ")} 등 ${xs.length}일` : xs.map(md).join(", "));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const diag = facts ? diagnoseEvent(facts) : null;
  const options = selected && c ? await optionComparison(selected.brandId, { start: c.pre.start, end: c.pre.end }, { start: c.post.start, end: c.post.end }) : [];

  const rows: { label: string; pre: string; post: string; change: string; tone?: "good" | "bad" }[] = c
    ? [
        { label: "총매출", pre: won(c.pre.grossSales), post: won(c.post.grossSales), change: percent(v(c.grossSalesChange), 1, true), tone: "good" },
        { label: "순매출", pre: won(c.pre.netSales), post: won(c.post.netSales), change: percent(v(c.netSalesChange), 1, true), tone: "good" },
        { label: "상품결제건수", pre: String(c.pre.paymentCount), post: String(c.post.paymentCount), change: percent(v(c.paymentCountChange), 1, true), tone: "good" },
        { label: "방문수", pre: String(c.pre.visits), post: String(c.post.visits), change: percent(v(c.visitsChange), 1, true), tone: "good" },
        { label: "구매전환율", pre: percent(c.pre.conversionRate, 2), post: percent(c.post.conversionRate, 2), change: pp(v(c.conversionRatePointChange)), tone: "good" },
        { label: "건당 매출", pre: won(v(c.revenuePerPaymentPre)), post: won(v(c.revenuePerPaymentPost)), change: percent(v(c.revenuePerPaymentChange), 1, true), tone: "bad" },
        { label: "판매자 부담 할인", pre: won(c.pre.sellerDiscount), post: won(c.post.sellerDiscount), change: won(c.sellerDiscountIncrease, { sign: true }), tone: "bad" },
        { label: "총 광고비", pre: won(c.preAds.totalSpend), post: won(c.postAds.totalSpend), change: percent(v(c.adSpendChange), 1, true) },
        { label: "검색광고 ROAS", pre: percent(v(c.preAds.saRoas), 0), post: percent(v(c.postAds.saRoas), 0), change: pp(v(c.postAds.saRoas)! - v(c.preAds.saRoas)!, 0) },
        { label: "GFA ROAS", pre: percent(v(c.preAds.gfaRoas), 0), post: percent(v(c.postAds.gfaRoas), 0), change: pp(v(c.postAds.gfaRoas)! - v(c.preAds.gfaRoas)!, 0) },
        { label: "순매출 대비 광고비", pre: percent(v(c.preAds.adCostRatio)), post: percent(v(c.postAds.adCostRatio)), change: pp(v(c.postAds.adCostRatio)! - v(c.preAds.adCostRatio)!, 1) },
        { label: "MER (순매출 ÷ 광고비)", pre: times(v(c.preAds.merNet)), post: times(v(c.postAds.merNet)), change: "" },
        { label: "광고비 뺀 매출 (원가 전)", pre: won(c.preAds.netAfterAdSpend), post: won(c.postAds.netAfterAdSpend), change: won(c.postAds.netAfterAdSpend.minus(c.preAds.netAfterAdSpend), { sign: true }) },
      ]
    : [];

  return (
    <div className="space-y-4">
      <PageHeader title="이벤트 분석" desc="행사 전후를 하루 평균으로 비교하고, 행사가 정말 효과가 있었는지 쉬운 말로 답해 드려요." />
      <div className="flex flex-wrap gap-2">
        {promos.map((p) => (
          <a key={p.id} href={`/events?id=${p.id}`} className={`rounded-md border px-3 py-1.5 text-[13px] ${p.id === selected?.id ? "border-fg bg-fg text-bg" : "border-line bg-card"}`}>
            {p.name} · {p.brand.name} {p.source === "DEMO" ? "(데모)" : ""}
          </a>
        ))}
      </div>

      {selected && eff ? (
        <p className="text-[12px] text-muted">
          비교 기간: 행사 전 {rangeLabel(win!.preStart, win!.preEnd)} vs 행사 {rangeLabel(eff.window.postStart, eff.window.postEnd)}
          {eff.clipped && !eff.notStarted ? ` — 행사가 ${md(eff.originalEnd)}까지라 아직 진행 중이에요. 숫자가 나온 어제까지만 비교해요.` : ""}
        </p>
      ) : null}
      {!selected || !c ? (
        <Card>
          {!selected ? (
            <Empty title="등록한 이벤트가 없어요" desc="아래에서 이벤트를 등록하면 행사 전과 하루 평균으로 비교해요." />
          ) : gaps?.notStarted ? (
            <Empty title="행사가 아직 시작 전이에요" desc="행사 첫날이 지나면 다음 날부터 비교해요." />
          ) : (
            <Empty
              title="이 기간 매출 숫자가 비어 있어 비교하지 못했어요"
              desc={[
                gaps?.pre.length ? `행사 전: ${dayList(gaps.pre)} 매출이 없어요.` : null,
                gaps?.post.length ? `행사 기간: ${dayList(gaps.post)} 매출이 없어요.` : null,
                [...(gaps?.pre ?? []), ...(gaps?.post ?? [])].some((d) => d < addDays(process.env.APP_TODAY ?? seoulToday(), -60))
                  ? "스마트스토어 주문은 지난 60일까지만 자동으로 가져와요. 더 이전 날짜는 데이터 관리에서 스마트스토어 일별 매출 파일을 올려 주세요."
                  : "최근 날짜라면 매시 자동 수집을 기다리거나, 데이터 관리에서 수집 작업이 실패하지 않았는지 확인해 주세요.",
              ]
                .filter(Boolean)
                .join(" ")}
            />
          )}
        </Card>
      ) : (
        <>
          {diag?.provisional ? (
            <EasyNote title="잠정 평가">
              {diag.provisionalReasons.join(" ")}
            </EasyNote>
          ) : null}
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card>
              <CardHeader title="행사 전 · 후 비교 (하루 평균)" desc={`${c.pre.label} vs ${c.post.label} — 기간 길이가 달라 하루 평균으로 비교해요`} />
              <table className="w-full text-[13px]">
                <thead className="text-[12px] text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 text-left font-medium">지표</th>
                    <th className="px-2 py-2 text-right font-medium">행사 전</th>
                    <th className="px-2 py-2 text-right font-medium">행사 후</th>
                    <th className="px-4 py-2 text-right font-medium">변화</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.label} className="border-b border-line last:border-0">
                      <td className="px-4 py-2">{r.label}</td>
                      <td className="px-2 py-2 text-right">{r.pre}</td>
                      <td className="px-2 py-2 text-right">{r.post}</td>
                      <td className="px-4 py-2 text-right font-medium">{r.change}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="border-t border-line px-4 py-3 text-[12px] text-muted">
                기간 합계: 총매출 {won(c.totals.preGross)}({c.pre.days}일) → {won(c.totals.postGross)}({c.post.days}일) · 합계는 하루 평균 × 일수로 계산
                {c.postAds.conversionRevenueExceedsSales ? (
                  <p className="mt-1 text-warn">
                    ⚠ 행사 후 광고 전환매출 단순합({won(c.postAds.conversionRevenueSimpleSum)})이 실제 총매출({won(c.post.grossSales)})보다 커요. 광고 매출은 중복 집계됐을 수 있어요.
                  </p>
                ) : null}
              </div>
            </Card>

            <Card>
              <CardHeader title="자동 진단" desc="확인된 사실 · 추정 · 가설을 구분해서 보여 드려요" />
              <ul className="divide-y divide-line">
                {diag?.answers.map((a) => (
                  <li key={a.question} className="px-4 py-3">
                    <p className="flex items-start justify-between gap-2 text-[13px] font-semibold">
                      {a.question} <Badge tone={CONF_TONE[a.confidence]}>{a.confidence}</Badge>
                    </p>
                    <p className="mt-1 text-[13px] leading-relaxed">{a.answer}</p>
                    {a.evidence.map((e) => (
                      <p key={e} className="text-[12px] text-muted">· {e}</p>
                    ))}
                    {a.needed?.length ? (
                      <div className="mt-2 rounded-md bg-subtle px-3 py-2 text-[12px]">
                        <p className="font-semibold">더 정확히 답하려면 필요한 데이터</p>
                        {a.needed.map((x) => (
                          <p key={x.what} className="mt-1">
                            · <b>{x.what}</b>
                            <br />
                            <span className="text-muted">
                              어디서: {x.where}
                              {x.href ? (
                                <>
                                  {" "}
                                  <a href={x.href} className="text-primary underline">바로 가기 →</a>
                                </>
                              ) : null}
                            </span>
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
              {diag?.outcomes.length ? (
                <div className="space-y-1.5 border-t border-line px-4 py-3">
                  <span className="text-[12px] text-muted">결과 분류</span>
                  {diag.outcomes.map((o) => (
                    <p key={o} className="text-[12px]">
                      <Badge tone="warn">{o}</Badge> <span className="text-muted">{diag.outcomeReasons[o]}</span>
                    </p>
                  ))}
                </div>
              ) : null}
            </Card>
          </div>

          {options.length ? (
            <Card id="options">
              <CardHeader
                title="옵션별 판매 변화"
                desc={`행사 전 ${rangeLabel(c!.pre.start, c!.pre.end)} vs 행사 ${rangeLabel(c!.post.start, c!.post.end)} · 하루 평균 · 스마트스토어 주문 기준 (취소 · 반품 제외)`}
              />
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead className="text-[12px] text-muted">
                    <tr className="border-b border-line">
                      <th className="px-4 py-2 text-left font-medium">상품</th>
                      <th className="px-2 py-2 text-left font-medium">옵션</th>
                      <th className="px-2 py-2 text-right font-medium">행사 전 하루 판매 개수</th>
                      <th className="px-2 py-2 text-right font-medium">행사 중 하루 판매 개수</th>
                      <th className="px-2 py-2 text-right font-medium">늘어난 개수</th>
                      <th className="px-2 py-2 text-right font-medium">1개당 금액 (전 → 중)</th>
                      <th className="px-4 py-2 text-right font-medium">행사 중 하루 매출</th>
                    </tr>
                  </thead>
                  <tbody>
                    {options.slice(0, 20).map((o) => (
                      <tr key={o.product + o.option} className="border-b border-line last:border-0">
                        <td className="max-w-[280px] truncate px-4 py-2" title={o.product}>{o.product}</td>
                        <td className="px-2 py-2">{o.option}</td>
                        <td className="num px-2 py-2 text-right">{o.preQtyPerDay}</td>
                        <td className="num px-2 py-2 text-right">{o.postQtyPerDay}</td>
                        <td className={`num px-2 py-2 text-right ${(o.qtyChangePerDay ?? 0) > 0 ? "text-good" : (o.qtyChangePerDay ?? 0) < 0 ? "text-bad" : ""}`}>
                          {o.qtyChangePerDay !== null && o.qtyChangePerDay > 0 ? "+" : ""}
                          {o.qtyChangePerDay}
                        </td>
                        <td className="num px-2 py-2 text-right">
                          {o.prePricePerUnit !== null ? won(o.prePricePerUnit) : "-"} → {o.postPricePerUnit !== null ? won(o.postPricePerUnit) : "-"}
                        </td>
                        <td className="num px-4 py-2 text-right">{won(o.postSalesPerDay)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="border-t border-line px-4 py-2 text-[12px] text-muted">
                늘어난 개수가 많은 순서예요{options.length > 20 ? ` (${options.length}개 중 위 20개)` : ""}. 1개당 금액이 싼 옵션이 많이 늘었으면 &lsquo;싼 옵션에 몰렸다&rsquo;고 볼 수 있고, 같은 옵션의 1개당 금액이 줄었으면 할인 때문이에요.
              </p>
            </Card>
          ) : null}

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="상품별 매출 변화" desc="실제 판매금액 · 하루 평균" />
              <table className="w-full text-[13px]">
                <thead className="text-[12px] text-muted">
                  <tr className="border-b border-line">
                    <th className="px-4 py-2 text-left font-medium">상품</th>
                    <th className="px-2 py-2 text-right font-medium">전 합계</th>
                    <th className="px-2 py-2 text-right font-medium">후 합계</th>
                    <th className="px-4 py-2 text-right font-medium">하루 평균 변화</th>
                  </tr>
                </thead>
                <tbody>
                  {facts!.products.map((p) => {
                    const g = dailyAverageGrowth(p.preTotal, p.preDays, p.postTotal, p.postDays);
                    return (
                      <tr key={p.name} className="border-b border-line last:border-0">
                        <td className="px-4 py-2">{p.name}</td>
                        <td className="px-2 py-2 text-right">{won(p.preTotal)}</td>
                        <td className="px-2 py-2 text-right">{won(p.postTotal)}</td>
                        <td className="px-4 py-2 text-right">{g.ok ? percent(g.value, 1, true) : p.preTotal === 0 ? "신규 판매" : "-"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
            <Card>
              <CardHeader title="같은 시기 광고 · 운영 변화" desc="매출 변화에 함께 영향을 줬을 수 있는 일들" />
              <ul className="space-y-1.5 p-4 text-[13px]">
                {facts!.changes.map((x) => (
                  <li key={x.date + x.description}>
                    <span className="num text-muted">{rangeLabel(x.date, x.date)}</span> {x.description}
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      )}

      {selected && selected.source !== "DEMO" ? (
        <Card>
          <CardHeader title={`'${selected.name}' 고치기`} desc="날짜 · 비교 일수를 바꾸면 비교가 다시 계산돼요" right={<DeleteEvent id={selected.id} name={selected.name} />} />
          <div className="p-4">
            <EventForm
              key={selected.id}
              brands={brands.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name }))}
              initial={{
                id: selected.id,
                brandId: selected.brandId,
                name: selected.name,
                startDate: iso(selected.startDate),
                endDate: selected.endDate ? iso(selected.endDate) : iso(selected.startDate),
                preDays: win?.preStart ? daysBetween({ start: win.preStart, end: win.preEnd }) : 7,
                targetSales: selected.targetSales?.toString(),
                sellerDiscount: selected.sellerDiscount?.toString(),
                extraAdSpend: selected.extraAdSpend?.toString(),
                memo: selected.memo ?? undefined,
              }}
            />
          </div>
        </Card>
      ) : null}
      <Card>
        <CardHeader title="새 이벤트 등록" desc="등록하면 행사 전 같은 일수와 자동으로 비교해요" />
        <div className="p-4">
          <EventForm brands={brands.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name }))} />
        </div>
      </Card>
    </div>
  );
}
