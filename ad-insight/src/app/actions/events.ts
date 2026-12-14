"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { addDays, daysBetween } from "@/lib/data/period";

const d = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const schema = z.object({
  brandId: z.string().min(1),
  name: z.string().min(1).max(100),
  startDate: d,
  endDate: d,
  preDays: z.coerce.number().int().min(1).max(60),
  sellerDiscount: z.coerce.number().min(0).optional(),
  extraAdSpend: z.coerce.number().min(0).optional(),
  targetSales: z.coerce.number().min(0).optional(),
  memo: z.string().max(2000).optional(),
});

export async function createEvent(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const s = await requireRole("ANALYST");
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => v !== ""));
  const p = schema.safeParse(raw);
  if (!p.success) return { error: "입력값을 확인해 주세요 (이름 · 시작일 · 종료일은 필수)." };
  if (p.data.endDate < p.data.startDate) return { error: "종료일이 시작일보다 빨라요." };
  await assertBrandAccess(s, p.data.brandId);
  const len = daysBetween({ start: p.data.startDate, end: p.data.endDate });
  const preEnd = addDays(p.data.startDate, -1);
  const preStart = addDays(p.data.startDate, -p.data.preDays);
  await prisma.promotion.create({
    data: {
      brandId: p.data.brandId,
      name: p.data.name,
      startDate: new Date(p.data.startDate),
      endDate: new Date(p.data.endDate),
      sellerDiscount: p.data.sellerDiscount,
      extraAdSpend: p.data.extraAdSpend,
      targetSales: p.data.targetSales,
      memo: p.data.memo,
      source: "MANUAL",
      comparison: {
        preStart,
        preEnd,
        postStart: p.data.startDate,
        postEnd: p.data.endDate,
        baselineStart: addDays(preStart, -7),
        baselineEnd: addDays(preStart, -1),
        lengthDays: len,
      },
    },
  });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "EVENT_CREATE", target: p.data.name } });
  revalidatePath("/events");
  return { ok: true };
}
