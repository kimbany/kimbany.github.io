"use client";
import { useActionState } from "react";
import { createEvent, updateEvent } from "@/app/actions/events";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export interface EventInitial {
  id: string;
  brandId: string;
  name: string;
  startDate: string;
  endDate: string;
  preDays: number;
  targetSales?: string;
  sellerDiscount?: string;
  extraAdSpend?: string;
  memo?: string;
}

export function EventForm({ brands, initial }: { brands: { id: string; name: string }[]; initial?: EventInitial }) {
  const [state, action, pending] = useActionState(initial ? updateEvent : createEvent, {});
  const p = initial ? `ev-${initial.id}` : "ev";
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {initial ? <input type="hidden" name="id" value={initial.id} /> : null}
      <div>
        <Label htmlFor={`${p}-brand`}>브랜드</Label>
        <Select id={`${p}-brand`} name="brandId" defaultValue={initial?.brandId} className="w-full">
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={`${p}-name`}>이벤트명</Label>
        <Input id={`${p}-name`} name="name" defaultValue={initial?.name} required placeholder="예: 설 선물 세일" />
      </div>
      <div>
        <Label htmlFor={`${p}-start`}>시작일</Label>
        <Input id={`${p}-start`} name="startDate" defaultValue={initial?.startDate} type="date" required />
      </div>
      <div>
        <Label htmlFor={`${p}-end`}>종료일</Label>
        <Input id={`${p}-end`} name="endDate" defaultValue={initial?.endDate} type="date" required />
      </div>
      <div>
        <Label htmlFor={`${p}-pre`}>행사 전 비교 일수</Label>
        <Select id={`${p}-pre`} name="preDays" defaultValue={String(initial?.preDays ?? 7)} className="w-full">
          {[...new Set([3, 7, 14, 30, initial?.preDays ?? 7])].sort((a, b) => a - b).map((n) => (
            <option key={n} value={n}>행사 전 {n}일</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor={`${p}-target`}>목표 매출 (원, 선택)</Label>
        <Input id={`${p}-target`} name="targetSales" defaultValue={initial?.targetSales} type="number" min={0} />
      </div>
      <div>
        <Label htmlFor={`${p}-disc`}>판매자 부담 할인 예상 (원, 선택)</Label>
        <Input id={`${p}-disc`} name="sellerDiscount" defaultValue={initial?.sellerDiscount} type="number" min={0} />
      </div>
      <div>
        <Label htmlFor={`${p}-ad`}>추가 광고비 (원, 선택)</Label>
        <Input id={`${p}-ad`} name="extraAdSpend" defaultValue={initial?.extraAdSpend} type="number" min={0} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor={`${p}-memo`}>메모</Label>
        <Textarea id={`${p}-memo`} name="memo" defaultValue={initial?.memo} rows={2} />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Button variant="primary" disabled={pending}>{pending ? "저장 중…" : initial ? "고친 내용 저장" : "이벤트 등록"}</Button>
        {state?.error ? <span className="text-[12px] text-bad">{state.error}</span> : null}
        {state?.ok ? <span className="text-[12px] text-good">{initial ? "저장했어요." : "등록했어요."}</span> : null}
      </div>
    </form>
  );
}
