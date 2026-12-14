"use client";
import { useActionState } from "react";
import { addCost, addProduct } from "@/app/actions/costs";
import { Button, Input, Label, Select } from "@/components/ui/primitives";

export function ProductForm({ brands }: { brands: { id: string; name: string }[] }) {
  const [st, action, pending] = useActionState(addProduct, {});
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <div>
        <Label htmlFor="p-brand">브랜드</Label>
        <Select id="p-brand" name="brandId">
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="p-name">상품명</Label>
        <Input id="p-name" name="name" required placeholder="시나노골드" className="w-48" />
      </div>
      <div>
        <Label htmlFor="p-opt">옵션</Label>
        <Input id="p-opt" name="option" placeholder="2kg" className="w-32" />
      </div>
      <Button disabled={pending}>상품 · 옵션 추가</Button>
      {st.error ? <span className="text-[12px] text-bad">{st.error}</span> : null}
      {st.ok ? <span className="text-[12px] text-good">추가했어요 (상품군 자동 분류)</span> : null}
    </form>
  );
}

const FIELDS: [string, string, string?][] = [
  ["salePrice", "판매가 *"],
  ["purchaseCost", "매입원가"],
  ["shippingCost", "배송비(택배)"],
  ["customerShippingFee", "고객 부담 배송비"],
  ["boxCost", "박스"],
  ["packagingCost", "포장재"],
  ["icePackCost", "아이스팩"],
  ["cushionCost", "완충재"],
  ["laborCost", "작업 인건비"],
  ["sellerCoupon", "판매자 부담 쿠폰"],
  ["otherVariableCost", "기타 변동비"],
  ["platformFeePct", "네이버 수수료 %", "0.1"],
  ["paymentFeePct", "결제 수수료 %", "0.1"],
  ["wastePct", "예상 폐기율 %", "0.1"],
];

export function CostForm({ optionId, today }: { optionId: string; today: string }) {
  const [st, action, pending] = useActionState(addCost, {});
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="optionId" value={optionId} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        <div>
          <Label htmlFor={`vf-${optionId}`}>적용 시작일 *</Label>
          <Input id={`vf-${optionId}`} name="validFrom" type="date" defaultValue={today} required />
        </div>
        {FIELDS.map(([k, l, step]) => (
          <div key={k}>
            <Label htmlFor={`${k}-${optionId}`}>{l}</Label>
            <Input id={`${k}-${optionId}`} name={k} type="number" min={0} step={step ?? "1"} required={k === "salePrice"} />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-3 text-[12px]">
        <label className="flex items-center gap-1"><input type="checkbox" name="isActual" /> 실제 비용 (체크 안 하면 추정)</label>
        <label className="flex items-center gap-1"><input type="checkbox" name="feesAlreadyInSettlement" /> 수수료가 정산금액에 이미 빠져 있음 (이중 차감 방지)</label>
        <Button size="sm" variant="primary" disabled={pending}>원가 저장</Button>
        {st.error ? <span className="text-bad">{st.error}</span> : null}
        {st.ok ? <span className="text-good">저장했어요. 이전 원가는 기록으로 남아요.</span> : null}
      </div>
    </form>
  );
}
