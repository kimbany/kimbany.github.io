import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const STATE_COOKIE = "adi_c24_state";

/** 개발자센터 Redirect URI 에 똑같이 적어야 하는 주소. APP_URL(배포 주소)을 쓰고, 없으면 지금 요청의 주소 */
export function cafe24RedirectUri(req: Request) {
  const base = process.env.APP_URL?.replace(/\/$/, "") || (() => {
    const h = req.headers;
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? new URL(req.url).host;
    const proto = h.get("x-forwarded-proto") ?? new URL(req.url).protocol.replace(":", "");
    return `${proto}://${host}`;
  })();
  return `${base}/api/oauth/cafe24/callback`;
}

const sign = (v: string) => createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`cafe24-state:${v}`).digest("base64url");

/** state = 임의값.인증정보id, 쿠키에는 서명을 붙여 저장 (위조 · 다른 창 방지) */
export function newState(credentialId: string) {
  const state = `${randomBytes(16).toString("base64url")}.${credentialId}`;
  return { state, cookie: `${state}.${sign(state)}` };
}
export function checkState(cookie: string | undefined, state: string | null): string | null {
  if (!cookie || !state) return null;
  const i = cookie.lastIndexOf(".");
  const v = cookie.slice(0, i);
  const s = cookie.slice(i + 1);
  const expect = sign(v);
  if (v !== state || s.length !== expect.length || !timingSafeEqual(Buffer.from(s), Buffer.from(expect))) return null;
  return v.slice(v.indexOf(".") + 1) || null;
}
