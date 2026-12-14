"use server";
import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { bootstrap } from "@/lib/db/bootstrap";
import { ensureBootstrapped } from "@/lib/db/ensure";
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession } from "@/lib/auth/session-token";

const schema = z.object({ email: z.string().email().max(200), password: z.string().min(1).max(200) });

// 간단한 로그인 시도 제한 (프로세스 메모리 — 여러 서버로 늘리면 DB/Redis 로 옮긴다)
const attempts = new Map<string, { n: number; until: number }>();

export async function login(_: unknown, form: FormData): Promise<{ error?: string }> {
  const parsed = schema.safeParse({ email: form.get("email"), password: form.get("password") });
  if (!parsed.success) return { error: "이메일과 비밀번호를 확인해 주세요." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
  const key = `${ip}|${parsed.data.email}`;
  const a = attempts.get(key);
  if (a && a.n >= 5 && a.until > Date.now()) return { error: "로그인 시도가 너무 많아요. 10분 뒤 다시 시도해 주세요." };

  // 처음 실행이면 기본 데이터 · 관리자 계정을 자동으로 만든다 (이미 있으면 그대로)
  await ensureBootstrapped();
  const email = parsed.data.email.trim().toLowerCase();
  let user = await prisma.user.findUnique({ where: { email }, include: { memberships: true } });
  let ok = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
  // 관리자 복구: 서버 비밀값(ADMIN_EMAIL · ADMIN_PASSWORD)과 정확히 같으면 관리자 계정을 다시 맞춘다.
  // 비밀값을 바꾸고 다시 배포하면 비밀번호를 잊었을 때 되찾을 수 있다. (비밀값은 서버에만 있음)
  if (!ok && isEnvAdmin(email, parsed.data.password)) {
    await bootstrap(prisma, { demo: false, adminEmail: process.env.ADMIN_EMAIL, adminPassword: process.env.ADMIN_PASSWORD });
    const u = await prisma.user.findUnique({ where: { email } });
    if (u) await prisma.user.update({ where: { id: u.id }, data: { passwordHash: await bcrypt.hash(parsed.data.password, 12) } });
    user = await prisma.user.findUnique({ where: { email }, include: { memberships: true } });
    ok = !!user;
  }
  if (!user || !ok || user.memberships.length === 0) {
    attempts.set(key, { n: (a?.n ?? 0) + 1, until: Date.now() + 10 * 60 * 1000 });
    return { error: "이메일 또는 비밀번호가 맞지 않아요." };
  }
  attempts.delete(key);
  const m = user.memberships[0];
  const token = await signSession({ uid: user.id, oid: m.organizationId, role: m.role, name: user.name });
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.INSECURE_COOKIE !== "1",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await prisma.auditLog.create({ data: { userId: user.id, action: "LOGIN" } });
  redirect("/dashboard");
}

function isEnvAdmin(email: string, password: string): boolean {
  const e = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const p = process.env.ADMIN_PASSWORD;
  if (!e || !p || e !== email) return false;
  const a = Buffer.from(password);
  const b = Buffer.from(p);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
