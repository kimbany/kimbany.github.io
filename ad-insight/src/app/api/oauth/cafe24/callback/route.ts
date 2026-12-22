import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { loadClient, testConnection } from "@/lib/integrations/credentials";
import { STATE_COOKIE, cafe24RedirectUri, checkState } from "@/lib/integrations/cafe24/oauth";
import { redact } from "@/lib/security/sanitize";

/** 카페24 로그인 · 동의 후 돌아오는 곳: state 확인 → code 를 토큰으로 바꿔 암호화 저장 → 연결 테스트 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (msg: string) => {
    const r = NextResponse.redirect(new URL(`/settings?cafe24=${encodeURIComponent(msg)}`, cafe24RedirectUri(req)));
    r.cookies.delete({ name: STATE_COOKIE, path: "/api/oauth/cafe24" });
    return r;
  };
  try {
    const s = await requireRole("ADMIN");
    const jar = await cookies();
    const credId = checkState(jar.get(STATE_COOKIE)?.value, url.searchParams.get("state"));
    if (!credId) return back("확인 값이 맞지 않아요. 설정에서 '카페24 로그인으로 연결'을 다시 눌러 주세요.");
    const err = url.searchParams.get("error");
    if (err) return back(`카페24가 연결을 거절했어요 (${err.slice(0, 60)}). 개발자센터 앱 권한(주문 읽기 · 접속통계 읽기)을 확인해 주세요.`);
    const code = url.searchParams.get("code");
    if (!code) return back("카페24에서 코드를 받지 못했어요. 다시 시도해 주세요.");
    const c = await prisma.apiCredential.findUnique({ where: { id: credId } });
    if (!c || c.kind !== "CAFE24") return back("카페24 연결 정보를 찾을 수 없어요.");
    await assertBrandAccess(s, c.brandId);
    const iss = url.searchParams.get("iss");
    if (iss && iss !== `https://${c.publicId}.cafe24api.com`) return back("다른 쇼핑몰에서 온 응답이에요. 쇼핑몰 ID 를 확인해 주세요.");
    const l = await loadClient(c.id);
    if (l.kind !== "CAFE24") return back("카페24 연결 정보가 아니에요.");
    await l.client.exchangeCode(code, cafe24RedirectUri(req));
    const t = await testConnection(c.id);
    await prisma.apiCredential.update({ where: { id: c.id }, data: { lastTestedAt: new Date(), lastTestOk: t.ok, lastTestMessage: t.message } });
    await prisma.auditLog.create({ data: { userId: s.uid, action: "CAFE24_CONNECT", target: c.id, detail: { ok: t.ok } } });
    return back(t.ok ? "연결됐어요" : t.message);
  } catch (e) {
    console.error("[cafe24 callback]", redact({ message: (e as Error).message }));
    return back((e as Error).message.slice(0, 200));
  }
}
