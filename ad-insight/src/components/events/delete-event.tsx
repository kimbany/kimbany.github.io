"use client";
import { deleteEvent } from "@/app/actions/events";
import { Button } from "@/components/ui/primitives";

/** 이벤트 지우기 — 한 번 더 물어본다 */
export function DeleteEvent({ id, name }: { id: string; name: string }) {
  return (
    <form
      action={deleteEvent}
      onSubmit={(e) => {
        if (!confirm(`'${name}' 이벤트를 지울까요? 매출 · 광고 숫자는 지워지지 않아요.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button size="sm">이벤트 지우기</Button>
    </form>
  );
}
