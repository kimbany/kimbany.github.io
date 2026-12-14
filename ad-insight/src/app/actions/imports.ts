"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { cancelImport } from "@/lib/imports/commit";

export async function cancelImportAction(form: FormData) {
  const s = await requireRole("ANALYST");
  const id = z.string().max(40).parse(form.get("id"));
  const imp = await prisma.dataImport.findUnique({ where: { id } });
  if (!imp || imp.status !== "ACTIVE") return;
  await assertBrandAccess(s, imp.brandId);
  await cancelImport(id);
  await prisma.auditLog.create({ data: { userId: s.uid, action: "DATA_IMPORT_CANCEL", target: id } });
  revalidatePath("/data");
}
