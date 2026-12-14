"use client";
import { useActionState } from "react";
import { login } from "@/app/actions/auth";
import { Button, Input, Label } from "@/components/ui/primitives";

export function LoginForm() {
  const [state, action, pending] = useActionState(login, {});
  return (
    <form action={action} className="space-y-3 rounded-[10px] border border-line bg-card p-5">
      <div>
        <Label htmlFor="email">이메일</Label>
        <Input id="email" name="email" type="email" autoComplete="username" required />
      </div>
      <div>
        <Label htmlFor="password">비밀번호</Label>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </div>
      {state?.error ? <p className="text-[12px] text-bad">{state.error}</p> : null}
      <Button variant="primary" className="w-full" disabled={pending}>
        {pending ? "확인 중…" : "로그인"}
      </Button>
    </form>
  );
}
