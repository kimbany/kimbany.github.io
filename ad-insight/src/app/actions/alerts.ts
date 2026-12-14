"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { allowedBrandIds, assertBrandAccess, requireRole } from "@/lib/auth/session";
import { runAlerts } from "@/lib/alerts/run";
import { getFilters } from "@/lib/filters";

export async function refreshAlerts(): Promise<{ ok: boolean; created: number }> {
  const s = await requireRole("VIEWER");
  const f = await getFilters();
  const allowed = await allowedBrandIds(s);
  const ids = f.brand === "all" ? allowed : allowed.filter((x) => x === f.brand);
  const r = await runAlerts(ids, f.range);
  revalidatePath("/alerts");
  return { ok: true, created: r.reduce((a, b) => a + b.created, 0) };
}

async function own(id: string) {
  const s = await requireRole("VIEWER");
  const a = await prisma.alert.findUnique({ where: { id: z.string().max(40).parse(id) } });
  if (!a) throw new Error("알림을 찾을 수 없어요.");
  await assertBrandAccess(s, a.brandId);
  return a;
}

export async function acknowledgeAlert(form: FormData) {
  const a = await own(String(form.get("id")));
  await prisma.alert.update({ where: { id: a.id }, data: { acknowledgedAt: new Date() } });
  revalidatePath("/alerts");
}

export async function snoozeAlert(form: FormData) {
  const a = await own(String(form.get("id")));
  const days = z.coerce.number().int().min(1).max(30).parse(form.get("days") ?? 1);
  await prisma.alert.update({ where: { id: a.id }, data: { snoozeUntil: new Date(Date.now() + days * 86400_000) } });
  revalidatePath("/alerts");
}

export async function toggleRule(form: FormData) {
  const s = await requireRole("ADMIN");
  const id = z.string().max(40).parse(form.get("id"));
  const r = await prisma.alertRule.findUnique({ where: { id } });
  if (!r) return;
  await assertBrandAccess(s, r.brandId);
  await prisma.alertRule.update({ where: { id }, data: { enabled: !r.enabled } });
  revalidatePath("/alerts");
}
