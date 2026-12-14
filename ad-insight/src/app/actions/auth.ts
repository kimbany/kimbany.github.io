"use server";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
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
  const user = await prisma.user.findUnique({ where: { email: parsed.data.email.trim().toLowerCase() }, include: { memberships: true } });
  const ok = user ? await bcrypt.compare(parsed.data.password, user.passwordHash) : false;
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

export async function logout() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
  redirect("/login");
}
