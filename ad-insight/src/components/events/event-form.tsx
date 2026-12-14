"use client";
import { useActionState } from "react";
import { createEvent } from "@/app/actions/events";
import { Button, Input, Label, Select, Textarea } from "@/components/ui/primitives";

export function EventForm({ brands }: { brands: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState(createEvent, {});
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor="ev-brand">브랜드</Label>
        <Select id="ev-brand" name="brandId" className="w-full">
          {brands.map((b) => (
            <option key={b.id} value={b.id}>{b.name}</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="ev-name">이벤트명</Label>
        <Input id="ev-name" name="name" required placeholder="예: 설 선물 세일" />
      </div>
      <div>
        <Label htmlFor="ev-start">시작일</Label>
        <Input id="ev-start" name="startDate" type="date" required />
      </div>
      <div>
        <Label htmlFor="ev-end">종료일</Label>
        <Input id="ev-end" name="endDate" type="date" required />
      </div>
      <div>
        <Label htmlFor="ev-pre">행사 전 비교 일수</Label>
        <Select id="ev-pre" name="preDays" defaultValue="7" className="w-full">
          {[3, 7, 14, 30].map((n) => (
            <option key={n} value={n}>행사 전 {n}일</option>
          ))}
        </Select>
      </div>
      <div>
        <Label htmlFor="ev-target">목표 매출 (원, 선택)</Label>
        <Input id="ev-target" name="targetSales" type="number" min={0} />
      </div>
      <div>
        <Label htmlFor="ev-disc">판매자 부담 할인 예상 (원, 선택)</Label>
        <Input id="ev-disc" name="sellerDiscount" type="number" min={0} />
      </div>
      <div>
        <Label htmlFor="ev-ad">추가 광고비 (원, 선택)</Label>
        <Input id="ev-ad" name="extraAdSpend" type="number" min={0} />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="ev-memo">메모</Label>
        <Textarea id="ev-memo" name="memo" rows={2} />
      </div>
      <div className="flex items-center gap-2 sm:col-span-2">
        <Button variant="primary" disabled={pending}>{pending ? "저장 중…" : "이벤트 등록"}</Button>
        {state?.error ? <span className="text-[12px] text-bad">{state.error}</span> : null}
        {state?.ok ? <span className="text-[12px] text-good">등록했어요.</span> : null}
      </div>
    </form>
  );
}
