/** 세션 토큰 (서명된 JWT). proxy(엣지)와 서버 양쪽에서 쓰므로 DB 접근이 없다. */
import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "adi_session";
export const SESSION_MAX_AGE = 60 * 60 * 12; // 12시간

export interface SessionPayload {
  uid: string;
  oid: string;
  role: "SUPER_ADMIN" | "ADMIN" | "ANALYST" | "VIEWER";
  name: string;
}

function key() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) throw new Error("AUTH_SECRET 환경변수(32자 이상)가 필요합니다.");
  return new TextEncoder().encode(s);
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ ...p })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(key());
}

export async function verifySession(token: string | undefined): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, key(), { algorithms: ["HS256"] });
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}
