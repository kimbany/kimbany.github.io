import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/client";

/** 상태 확인 (로그인 불필요) — 내부 정보는 내보내지 않는다 */
export async function GET() {
  try {
    await prisma.dataSource.findFirst();
    return NextResponse.json({ ok: true, db: "ok" });
  } catch {
    return NextResponse.json({ ok: false, db: "error" }, { status: 503 });
  }
}
