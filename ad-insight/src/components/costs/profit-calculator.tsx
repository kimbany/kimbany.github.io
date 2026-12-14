"use client";
import { useMemo, useState } from "react";
import { CALC_FAIL_LABEL, D } from "@/lib/calc/decimal";
import { adThresholds, unitEconomics } from "@/lib/calc/unit-economics";
import { percent, won } from "@/lib/format";
import { Input, Label } from "@/components/ui/primitives";

const F: [string, string][] = [
  ["salePrice", "판매가"],
  ["purchaseCost", "매입원가"],
  ["shippingCost", "택배비"],
  ["boxCost", "박스 · 포장"],
  ["platformFeePct", "수수료 %"],
  ["targetMarginPct", "목표 이익률 %"],
  ["agencyFeePct", "대행 수수료 % (광고비 대비)"],
  ["cvrPct", "예상 구매전환율 %"],
  ["currentRoas", "현재 ROAS %"],
];

/** 즉석 손익 계산기 — 숫자를 바꾸면 바로 손익분기 ROAS · 허용 CPA · CPC 가 바뀐다 */
export function ProfitCalculator() {
  const [v, setV] = useState<Record<string, string>>({ salePrice: "24900", purchaseCost: "11000", shippingCost: "3500", boxCost: "800", platformFeePct: "5.63", targetMarginPct: "10", agencyFeePct: "0", cvrPct: "5", currentRoas: "167" });
  const r = useMemo(() => {
    const u = unitEconomics({
      salePrice: v.salePrice || null,
      purchaseCost: v.purchaseCost || 0,
      shippingCost: v.shippingCost || 0,
      boxCost: v.boxCost || 0,
      platformFeeRate: D(v.platformFeePct || 0).div(100),
    });
    if (!u) return null;
    const t = adThresholds(u, { targetMarginRate: D(v.targetMarginPct || 0).div(100), agencyFeeRate: D(v.agencyFeePct || 0).div(100), expectedCvrRate: D(v.cvrPct || 0).div(100) });
    return { u, t };
  }, [v]);
  const show = (c: { ok: boolean; value?: import("decimal.js").default; reason?: keyof typeof CALC_FAIL_LABEL }, f: (x: import("decimal.js").default) => string) =>
    c.ok && c.value ? f(c.value) : CALC_FAIL_LABEL[c.reason ?? "missing"];
  const roasNow = Number(v.currentRoas || 0);
  const be = r?.t.breakEvenRoas.ok ? r.t.breakEvenRoas.value.toNumber() : null;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {F.map(([k, l]) => (
          <div key={k}>
            <Label htmlFor={`calc-${k}`}>{l}</Label>
            <Input id={`calc-${k}`} type="number" min={0} step="any" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} />
          </div>
        ))}
      </div>
      {r ? (
        <div className="space-y-2 text-[13px]" data-testid="calc-result">
          <div className="grid grid-cols-2 gap-2">
            <Stat label="1개 팔면 남는 돈 (광고비 전)" value={won(r.u.contribution)} />
            <Stat label="공헌이익률" value={show(r.u.marginRate, (x) => percent(x.times(100), 1))} />
            <Stat label="손익분기 ROAS" value={show(r.t.breakEvenRoas, (x) => percent(x, 1))} />
            <Stat label="목표 이익률 반영 ROAS" value={show(r.t.targetRoas, (x) => percent(x, 1))} />
            <Stat label="주문 1건에 쓸 수 있는 최대 광고비 (CPA)" value={show(r.t.maxCpa, (x) => won(x))} />
            <Stat label="클릭 1번에 쓸 수 있는 평균 최대 (CPC)" value={show(r.t.maxCpc, (x) => won(x))} />
          </div>
          <p className="rounded-md bg-subtle p-3 leading-relaxed">
            {be === null
              ? "원가가 판매가보다 커서 광고를 아무리 잘해도 이익이 나지 않아요. 판매가나 원가부터 조정해야 해요."
              : roasNow >= be
                ? `현재 ROAS ${percent(roasNow, 0)}는 손익분기 ${percent(be, 1)}보다 높아요. 이 광고는 원가를 빼도 이익이 남는 구간이에요.`
                : `현재 ROAS ${percent(roasNow, 0)}는 손익분기 ${percent(be, 1)}보다 낮아요. 지금 성과가 이어지면 광고로 팔수록 손해예요. 광고비 1만원으로 ${won(roasNow * 100)}어치 팔면 남는 돈은 약 ${won(roasNow * 100 * (r.u.marginRate.ok ? r.u.marginRate.value.toNumber() : 0))}이라 광고비보다 적어요.`}
          </p>
          <p className="text-[11px] text-muted">허용 최대 CPC 는 평균 클릭비용 기준 손익선이에요. 실제 입찰가와 같지 않아요.</p>
        </div>
      ) : (
        <p className="text-[13px] text-muted">판매가를 입력하세요.</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-md border border-line p-2.5">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="num text-[16px] font-bold">{value}</p>
    </div>
  );
}
