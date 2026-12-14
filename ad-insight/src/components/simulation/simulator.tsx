"use client";
import { useMemo, useState } from "react";
import { EFFICIENCY_NOTE, SCENARIOS, type SimInput, reverseTarget, simulate, withEfficiency } from "@/lib/calc/simulation";
import { CALC_FAIL_LABEL, type Calc } from "@/lib/calc/decimal";
import { num, percent, times, won } from "@/lib/format";
import { EasyNote, Input, Label } from "@/components/ui/primitives";

const FIELDS: [keyof SimInput, string][] = [
  ["dailyAdSpend", "하루 광고비 (원)"],
  ["avgCpc", "평균 클릭비용 CPC (원)"],
  ["clickToVisitPct", "클릭 후 방문율 (%)"],
  ["organicVisits", "광고 외 자연 방문 (하루)"],
  ["cvrPct", "구매전환율 (%)"],
  ["aov", "객단가 (원)"],
  ["costRatePct", "상품 원가율 (%)"],
  ["feePct", "판매 수수료 (%)"],
  ["shippingPerOrder", "주문당 배송비 (원)"],
  ["discountPct", "할인율 (%)"],
  ["targetMarginPct", "목표 이익률 (%)"],
];

const c = (x: Calc, f: (n: number) => string) => (x.ok ? f(x.value.toNumber()) : CALC_FAIL_LABEL[x.reason]);

export function Simulator({ initial }: { initial: SimInput }) {
  const [inp, setInp] = useState<SimInput>(initial);
  const [mode, setMode] = useState<"conservative" | "base" | "optimistic">("base");
  const [target, setTarget] = useState(2000000);
  const rows = useMemo(() => SCENARIOS.map((s) => ({ s, o: simulate(withEfficiency(inp, s.apply(inp), mode)) })), [inp, mode]);
  const rev = reverseTarget(inp, target);
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {FIELDS.map(([k, l]) => (
          <div key={k}>
            <Label htmlFor={`sim-${k}`}>{l}</Label>
            <Input id={`sim-${k}`} type="number" step="any" min={0} value={inp[k]} onChange={(e) => setInp({ ...inp, [k]: Number(e.target.value) })} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-[12px]">
        <span className="text-muted">광고비 늘릴 때 효율 가정:</span>
        {(["conservative", "base", "optimistic"] as const).map((m) => (
          <button key={m} onClick={() => setMode(m)} className={`rounded border px-2 py-1 ${mode === m ? "border-fg bg-fg text-bg" : "border-line"}`}>
            {m === "conservative" ? "보수적" : m === "base" ? "기본" : "낙관적"}
          </button>
        ))}
      </div>
      <p className="text-[12px] text-muted">{EFFICIENCY_NOTE}</p>
      <div className="overflow-x-auto rounded-[10px] border border-line bg-card">
        <table className="w-full text-[13px]" data-testid="sim-table">
          <thead className="text-[12px] text-muted">
            <tr className="border-b border-line">
              {["시나리오", "클릭", "방문", "주문", "하루 매출", "월 매출(30일)", "광고비", "광고비 뺀 이익(공헌)", "ROAS", "MER", "광고비율"].map((h) => (
                <th key={h} className="whitespace-nowrap px-3 py-2 text-right font-medium first:text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ s, o }) => (
              <tr key={s.key} className={`border-b border-line last:border-0 ${s.key === "now" ? "bg-subtle" : ""}`}>
                <td className="whitespace-nowrap px-3 py-2">{s.label}</td>
                <td className="px-3 py-2 text-right">{num(o.clicks)}</td>
                <td className="px-3 py-2 text-right">{num(o.visits)}</td>
                <td className="px-3 py-2 text-right">{num(o.orders, 1)}</td>
                <td className="px-3 py-2 text-right">{won(o.dailySales)}</td>
                <td className="px-3 py-2 text-right">{won(o.monthlySales)}</td>
                <td className="px-3 py-2 text-right">{won(o.adSpend)}</td>
                <td className={`px-3 py-2 text-right font-medium ${o.contribution.isNegative() ? "text-bad" : "text-good"}`}>{won(o.contribution)}</td>
                <td className="px-3 py-2 text-right">{c(o.roas, (n) => percent(n, 0))}</td>
                <td className="px-3 py-2 text-right">{c(o.mer, (n) => times(n))}</td>
                <td className="px-3 py-2 text-right">{c(o.adCostRatio, (n) => percent(n, 1))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <EasyNote>
        현재 조건에서 광고비 빼기 전 하루 이익은 {won(rows[0].o.breakEvenAdSpend)}예요. 하루 광고비가 이 금액을 넘으면 팔수록 손해예요 (손익분기 광고비). 계산식: 클릭 = 광고비 ÷ CPC, 방문 = 클릭 × 방문율 + 자연 방문, 주문 =
        방문 × 전환율, 매출 = 주문 × 객단가 × (1 − 할인율).
      </EasyNote>
      <div className="rounded-[10px] border border-line bg-card p-4">
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <Label htmlFor="target">목표 하루 매출 (원)</Label>
            <Input id="target" type="number" value={target} onChange={(e) => setTarget(Number(e.target.value))} className="w-44" />
          </div>
        </div>
        {rev ? (
          <div className="mt-3 grid grid-cols-2 gap-2 text-[13px] sm:grid-cols-3 lg:grid-cols-6">
            <Stat l="필요한 주문" v={`${num(rev.orders, 1)}건`} />
            <Stat l="필요한 방문" v={`${num(rev.visits)}명`} />
            <Stat l="광고로 더 데려와야 할 방문" v={`${num(rev.extraVisits)}명`} />
            <Stat l="예상 필요 광고비 (하루)" v={won(rev.needAdSpend)} />
            <Stat l="목표 이익을 지키며 쓸 수 있는 최대 광고비" v={won(rev.maxAllowedAdSpend)} />
            <Stat l="지금 구조로 가능?" v={rev.feasible ? "가능" : "어려움"} tone={rev.feasible ? "good" : "bad"} />
          </div>
        ) : (
          <p className="mt-2 text-[13px] text-muted">객단가와 전환율을 넣어 주세요.</p>
        )}
        {rev && !rev.feasible ? (
          <p className="mt-2 text-[13px]">광고비만 늘려서는 목표 이익을 지키며 이 매출을 만들기 어려워요. 전환율(상세페이지 · 리뷰 · 가격)이나 객단가(묶음 · 큰 용량)를 올리는 쪽을 같이 검토하세요.</p>
        ) : null}
      </div>
      <p className="text-[11px] text-muted">과거 성과가 앞으로도 같다는 보장은 없어요. 이 표는 입력한 가정대로 계산한 결과예요.</p>
    </div>
  );
}

function Stat({ l, v, tone }: { l: string; v: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-md border border-line p-2.5">
      <p className="text-[11px] text-muted">{l}</p>
      <p className={`num text-[15px] font-bold ${tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : ""}`}>{v}</p>
    </div>
  );
}
