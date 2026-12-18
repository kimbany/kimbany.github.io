"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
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

function buildData(p: z.infer<typeof schema>) {
  const len = daysBetween({ start: p.startDate, end: p.endDate });
  const preEnd = addDays(p.startDate, -1);
  const preStart = addDays(p.startDate, -p.preDays);
  return {
    brandId: p.brandId,
    name: p.name,
    startDate: new Date(p.startDate),
    endDate: new Date(p.endDate),
    sellerDiscount: p.sellerDiscount ?? null,
    extraAdSpend: p.extraAdSpend ?? null,
    targetSales: p.targetSales ?? null,
    memo: p.memo ?? null,
    comparison: {
      preStart,
      preEnd,
      postStart: p.startDate,
      postEnd: p.endDate,
      baselineStart: addDays(preStart, -7),
      baselineEnd: addDays(preStart, -1),
      lengthDays: len,
    },
  };
}

async function parse(form: FormData) {
  const s = await requireRole("ANALYST");
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => v !== ""));
  const p = schema.safeParse(raw);
  if (!p.success) return { error: "입력값을 확인해 주세요 (이름 · 시작일 · 종료일은 필수)." } as const;
  if (p.data.endDate < p.data.startDate) return { error: "종료일이 시작일보다 빨라요." } as const;
  await assertBrandAccess(s, p.data.brandId);
  return { s, data: p.data } as const;
}

export async function createEvent(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const r = await parse(form);
  if ("error" in r) return { error: r.error };
  await prisma.promotion.create({ data: { ...buildData(r.data), source: "MANUAL" } });
  await prisma.auditLog.create({ data: { userId: r.s.uid, action: "EVENT_CREATE", target: r.data.name } });
  revalidatePath("/events");
  return { ok: true };
}

/** 등록한 이벤트 고치기. 원래 브랜드와 바꿀 브랜드 모두 권한이 있어야 한다 */
export async function updateEvent(_: unknown, form: FormData): Promise<{ error?: string; ok?: boolean }> {
  const id = String(form.get("id") ?? "");
  const r = await parse(form);
  if ("error" in r) return { error: r.error };
  const cur = await prisma.promotion.findUnique({ where: { id } });
  if (!cur) return { error: "이벤트를 찾지 못했어요." };
  await assertBrandAccess(r.s, cur.brandId);
  await prisma.promotion.update({ where: { id }, data: buildData(r.data) });
  await prisma.auditLog.create({ data: { userId: r.s.uid, action: "EVENT_UPDATE", target: r.data.name } });
  revalidatePath("/events");
  return { ok: true };
}

/** 이벤트 지우기 (이벤트 정보만 지운다. 매출 · 광고 숫자는 그대로) */
export async function deleteEvent(form: FormData) {
  const s = await requireRole("ANALYST");
  const id = String(form.get("id") ?? "");
  const cur = await prisma.promotion.findUnique({ where: { id } });
  if (!cur) return;
  await assertBrandAccess(s, cur.brandId);
  await prisma.promotionProduct.deleteMany({ where: { promotionId: id } });
  await prisma.promotion.delete({ where: { id } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "EVENT_DELETE", target: cur.name } });
  revalidatePath("/events");
  redirect("/events");
}
