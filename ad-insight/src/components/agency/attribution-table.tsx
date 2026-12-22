import { Card, CardHeader } from "@/components/ui/primitives";
import { D, pct } from "@/lib/calc/decimal";
import { num, percent, won } from "@/lib/format";
import type { MetaAttribution, MetaAttributionRow } from "@/lib/agency/meta-report";

const roas = (value: string, spend: string) => {
  const c = pct(D(value), D(spend));
  return c.ok ? percent(c.value, 0) : "계산 불가";
};

function Row({ r, bold }: { r: MetaAttributionRow; bold?: boolean }) {
  const allValue = D(r.clickValue).plus(r.viewValue).toString();
  return (
    <tr className={bold ? "border-t border-line font-semibold" : ""}>
      <td className="px-3 py-2 whitespace-nowrap">{r.label}</td>
      <td className="px-3 py-2 text-right">{won(r.spend)}</td>
      <td className="px-3 py-2 text-right">
        {num(r.clickPurchases)}건<div className="text-[11px] text-muted">{won(r.clickValue)}</div>
      </td>
      <td className="px-3 py-2 text-right">
        {num(r.viewPurchases)}건<div className="text-[11px] text-muted">{won(r.viewValue)}</div>
      </td>
      <td className="px-3 py-2 text-right text-primary">{roas(r.clickValue, r.spend)}</td>
      <td className="px-3 py-2 text-right text-muted">{roas(allValue, r.spend)}</td>
    </tr>
  );
}

/** 메타 구매를 '광고를 눌러서 산 것'과 '보기만 하고 산 것'으로 나눈 표 */
export function AttributionTable({ a }: { a: MetaAttribution }) {
  return (
    <Card>
      <CardHeader
        title="클릭해서 산 것 vs 보기만 하고 산 것"
        desc="메타가 센 구매를 둘로 나눴어요. 광고 효과는 '클릭해서 산 것' 기준 ROAS 로 보는 게 안전해요."
      />
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead className="text-[12px] text-muted">
            <tr>
              <th className="px-3 py-2 text-left font-normal">주</th>
              <th className="px-3 py-2 text-right font-normal">광고비</th>
              <th className="px-3 py-2 text-right font-normal">클릭해서 산 것<div className="text-[11px]">누르고 7일 안</div></th>
              <th className="px-3 py-2 text-right font-normal">보기만 하고 산 것<div className="text-[11px]">보고 1일 안</div></th>
              <th className="px-3 py-2 text-right font-normal">ROAS (클릭만)</th>
              <th className="px-3 py-2 text-right font-normal">ROAS (모두)</th>
            </tr>
          </thead>
          <tbody>
            {a.weeks.map((r) => (
              <Row key={r.label} r={r} />
            ))}
            {a.weeks.length > 1 ? <Row r={a.total} bold /> : null}
          </tbody>
        </table>
      </div>
      <p className="px-4 py-3 text-[12px] leading-relaxed text-muted">
        · <b>클릭해서 산 것</b>: 광고를 눌러 자사몰에 들어온 뒤 7일 안에 산 사람. 광고 덕분일 가능성이 높아요.
        <br />· <b>보기만 하고 산 것</b>: 광고를 누르지 않고 화면에서 보기만 한 뒤 하루 안에 산 사람. 원래 사려던 사람(단골 · 검색해서 온 사람)도 섞여 있어서 광고 덕분이라고 보기 어려울 수 있어요.
        <br />· 메타 API 숫자 기준이라 대행사 보고서 숫자와 조금 다를 수 있어요.
      </p>
    </Card>
  );
}
