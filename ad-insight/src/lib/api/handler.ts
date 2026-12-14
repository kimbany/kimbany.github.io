import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AuthError } from "@/lib/auth/session";
import { redact } from "@/lib/security/sanitize";

/** 라우트 핸들러 공통 오류 처리 — 내부 오류 내용은 로그에만 (민감정보 제거) */
export function withErrors<A extends unknown[]>(fn: (...a: A) => Promise<Response>) {
  return async (...a: A) => {
    try {
      return await fn(...a);
    } catch (e) {
      if (e instanceof AuthError) return NextResponse.json({ error: e.message }, { status: e.status });
      if (e instanceof ZodError) return NextResponse.json({ error: "입력값을 확인해 주세요.", issues: e.issues.map((i) => i.message) }, { status: 400 });
      console.error("[api]", redact({ message: (e as Error).message }));
      return NextResponse.json({ error: "처리 중 오류가 났어요. 잠시 후 다시 시도해 주세요." }, { status: 500 });
    }
  };
}
