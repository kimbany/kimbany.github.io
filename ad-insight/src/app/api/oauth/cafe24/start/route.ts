import { NextResponse } from "next/server";
import { z } from "zod";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { withErrors } from "@/lib/api/handler";
import { prisma } from "@/lib/db/client";
import { authorizeUrl } from "@/lib/integrations/cafe24/client";
import { STATE_COOKIE, cafe24RedirectUri, newState } from "@/lib/integrations/cafe24/oauth";
import { decryptSecret } from "@/lib/security/crypto";

/** 설정의 '카페24 로그인으로 연결' → 카페24 로그인 · 권한 동의 화면으로 보낸다 (관리자만) */
export const GET = withErrors(async (req: Request) => {
  const s = await requireRole("ADMIN");
  const id = z.string().min(1).max(40).parse(new URL(req.url).searchParams.get("id"));
  const c = await prisma.apiCredential.findUnique({ where: { id } });
  if (!c || c.kind !== "CAFE24") return NextResponse.json({ error: "카페24 연결 정보를 찾을 수 없어요." }, { status: 404 });
  await assertBrandAccess(s, c.brandId);
  const secret = JSON.parse(decryptSecret(c.encryptedSecret)) as { clientId: string };
  const { state, cookie } = newState(c.id);
  const res = NextResponse.redirect(authorizeUrl(c.publicId, secret.clientId, cafe24RedirectUri(req), state));
  res.cookies.set(STATE_COOKIE, cookie, { httpOnly: true, secure: true, sameSite: "lax", path: "/api/oauth/cafe24", maxAge: 600 });
  return res;
});
