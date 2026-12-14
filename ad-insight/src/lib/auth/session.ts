import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/client";
import { filterAllowedBrands } from "./access";
import { SESSION_COOKIE, type SessionPayload, verifySession } from "./session-token";

export type Role = SessionPayload["role"];
const RANK: Record<Role, number> = { VIEWER: 0, ANALYST: 1, ADMIN: 2, SUPER_ADMIN: 3 };

export async function getSession(): Promise<SessionPayload | null> {
  const jar = await cookies();
  return verifySession(jar.get(SESSION_COOKIE)?.value);
}

/** 로그인 필수 (페이지용) */
export async function requireSession(): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

export class AuthError extends Error {
  constructor(public status: 401 | 403, message: string) {
    super(message);
  }
}

/** API 용: 로그인 + 최소 권한 확인 */
export async function requireRole(min: Role): Promise<SessionPayload> {
  const s = await getSession();
  if (!s) throw new AuthError(401, "로그인이 필요합니다.");
  if (RANK[s.role] < RANK[min]) throw new AuthError(403, "권한이 없습니다.");
  return s;
}

export function hasRole(s: SessionPayload, min: Role) {
  return RANK[s.role] >= RANK[min];
}

/** 이 사용자가 볼 수 있는 브랜드 id 목록 (서버 측 검증) */
export async function allowedBrandIds(s: SessionPayload): Promise<string[]> {
  const m = await prisma.organizationMember.findUnique({
    where: { organizationId_userId: { organizationId: s.oid, userId: s.uid } },
  });
  if (!m) return [];
  const all = await prisma.brand.findMany({ where: { organizationId: s.oid }, select: { id: true } });
  const ids = all.map((b) => b.id);
  return filterAllowedBrands(ids, m.brandIds);
}

/** 브랜드 접근 권한 확인. 권한 없는 브랜드면 403 */
export async function assertBrandAccess(s: SessionPayload, brandId: string) {
  const ids = await allowedBrandIds(s);
  if (!ids.includes(brandId)) throw new AuthError(403, "이 브랜드에 접근할 권한이 없습니다.");
}
