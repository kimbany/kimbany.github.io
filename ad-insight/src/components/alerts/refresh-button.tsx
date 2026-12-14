"use client";
import { useState, useTransition } from "react";
import { refreshAlerts } from "@/app/actions/alerts";
import { Button } from "@/components/ui/primitives";

export function RefreshAlerts() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="flex items-center gap-2">
      {msg ? <span className="text-[12px] text-muted">{msg}</span> : null}
      <Button
        variant="primary"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await refreshAlerts();
            setMsg(r.created ? `새 알림 ${r.created}개` : "새 알림 없음");
          })
        }
      >
        {pending ? "점검 중…" : "지금 점검하기"}
      </Button>
    </div>
  );
}
