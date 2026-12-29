"use client";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/primitives";

/** '지금 수집' — 누르면 바로 받아 오느라 1~2분 걸릴 수 있어 그동안 '받는 중'을 보여 준다 */
export function SyncButton({ disabled }: { disabled?: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button size="sm" disabled={disabled || pending}>
      {pending ? "받는 중… (1~2분)" : "지금 수집"}
    </Button>
  );
}
