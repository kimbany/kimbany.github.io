"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { classifyProduct } from "@/lib/products/grouping";
import { addDays } from "@/lib/data/period";

type R = { error?: string; ok?: boolean };
const num = z.coerce.number().min(0).optional();
const rate = z.coerce.number().min(0).max(100).optional(); // 화면은 % 로 입력

export async function addProduct(_: unknown, form: FormData): Promise<R> {
  const s = await requireRole("ANALYST");
  const p = z.object({ brandId: z.string().min(1), name: z.string().min(1).max(200), option: z.string().max(200).optional() }).safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "상품명을 입력해 주세요." };
  await assertBrandAccess(s, p.data.brandId);
  const groupName = classifyProduct(p.data.name);
  const group = groupName ? await prisma.productGroup.findFirst({ where: { brandId: p.data.brandId, name: groupName } }) : null;
  const product = await prisma.product.upsert({
    where: { brandId_name: { brandId: p.data.brandId, name: p.data.name } },
    update: {},
    create: { brandId: p.data.brandId, name: p.data.name, groupId: group?.id, source: "MANUAL" },
  });
  await prisma.productOption.upsert({
    where: { productId_name: { productId: product.id, name: p.data.option?.trim() || "기본" } },
    update: {},
    create: { productId: product.id, name: p.data.option?.trim() || "기본" },
  });
  revalidatePath("/costs");
  return { ok: true };
}

const costSchema = z.object({
  optionId: z.string().min(1),
  validFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  salePrice: z.coerce.number().positive(),
  purchaseCost: num,
  shippingCost: num,
  customerShippingFee: num,
  boxCost: num,
  packagingCost: num,
  icePackCost: num,
  cushionCost: num,
  laborCost: num,
  platformFeePct: rate,
  paymentFeePct: rate,
  sellerCoupon: num,
  otherVariableCost: num,
  wastePct: rate,
  isActual: z.string().optional(),
  feesAlreadyInSettlement: z.string().optional(),
  memo: z.string().max(500).optional(),
});

/** 원가 추가 — 기존 원가는 지우지 않고, 직전 원가의 종료일만 새 시작일 전날로 닫는다 */
export async function addCost(_: unknown, form: FormData): Promise<R> {
  const s = await requireRole("ANALYST");
  const raw = Object.fromEntries([...form.entries()].filter(([, v]) => v !== ""));
  const p = costSchema.safeParse(raw);
  if (!p.success) return { error: "적용 시작일과 판매가는 꼭 넣어 주세요. 숫자는 0 이상이어야 해요." };
  const opt = await prisma.productOption.findUnique({ where: { id: p.data.optionId }, include: { product: true } });
  if (!opt) return { error: "옵션을 찾을 수 없어요." };
  await assertBrandAccess(s, opt.product.brandId);
  const d = p.data;
  const from = new Date(d.validFrom);
  await prisma.$transaction(async (tx) => {
    const open = await tx.productCostHistory.findFirst({ where: { optionId: d.optionId, validTo: null, validFrom: { lt: from } }, orderBy: { validFrom: "desc" } });
    if (open) await tx.productCostHistory.update({ where: { id: open.id }, data: { validTo: new Date(addDays(d.validFrom, -1)) } });
    await tx.productCostHistory.create({
      data: {
        optionId: d.optionId,
        validFrom: from,
        salePrice: d.salePrice,
        purchaseCost: d.purchaseCost,
        shippingCost: d.shippingCost,
        customerShippingFee: d.customerShippingFee,
        boxCost: d.boxCost,
        packagingCost: d.packagingCost,
        icePackCost: d.icePackCost,
        cushionCost: d.cushionCost,
        laborCost: d.laborCost,
        platformFeeRate: d.platformFeePct !== undefined ? d.platformFeePct / 100 : undefined,
        paymentFeeRate: d.paymentFeePct !== undefined ? d.paymentFeePct / 100 : undefined,
        sellerCoupon: d.sellerCoupon,
        otherVariableCost: d.otherVariableCost,
        wasteRate: d.wastePct !== undefined ? d.wastePct / 100 : undefined,
        isActual: d.isActual === "on",
        feesAlreadyInSettlement: d.feesAlreadyInSettlement === "on",
        memo: d.memo,
        createdBy: s.uid,
      },
    });
  });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "COST_ADD", target: d.optionId } });
  revalidatePath("/costs");
  revalidatePath("/profitability");
  return { ok: true };
}
