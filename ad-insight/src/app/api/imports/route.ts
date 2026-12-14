import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { withErrors } from "@/lib/api/handler";
import { commitImport, fileHash } from "@/lib/imports/commit";
import { autoMap, parseRows, typeMismatch } from "@/lib/imports/parse";
import { readTable } from "@/lib/imports/read";
import { reportType } from "@/lib/imports/report-types";

const schema = z.object({
  brandId: z.string().min(1).max(64),
  reportType: z.enum(["STORE_DAILY", "SA_CAMPAIGN_DAILY", "GFA_CAMPAIGN_DAILY"]),
  step: z.enum(["preview", "commit"]),
  mapping: z.string().max(5000).optional(),
});

/** 미리보기(칸 연결 · 오류 확인) → 저장 두 단계. 미리보기에서는 아무것도 저장하지 않는다. */
export const POST = withErrors(async (req: Request) => {
  const session = await requireRole("ANALYST");
  const form = await req.formData();
  const f = schema.parse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  await assertBrandAccess(session, f.brandId);
  const def = reportType(f.reportType)!;
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "파일을 골라 주세요." }, { status: 400 });
  const buf = Buffer.from(await file.arrayBuffer());
  const t = readTable(file.name, buf);
  if (!t.ok) return NextResponse.json({ error: t.error }, { status: 400 });

  const hash = fileHash(buf);
  const dup = await prisma.dataImport.findFirst({ where: { brandId: f.brandId, fileHash: hash, status: "ACTIVE" } });
  const mapping = f.mapping ? z.record(z.string(), z.string().max(200)).parse(JSON.parse(f.mapping)) : autoMap(t.headers, def);
  for (const col of Object.values(mapping)) if (col && !t.headers.includes(col)) return NextResponse.json({ error: `'${col}' 칸이 파일에 없어요.` }, { status: 400 });
  const parsed = parseRows(t.rows, def, mapping);
  const warning = typeMismatch(t.headers, def.key);

  if (f.step === "preview") {
    return NextResponse.json({
      headers: t.headers,
      mapping,
      fields: def.fields,
      sample: parsed.rows.slice(0, 5).map((r) => r.values),
      rowCount: parsed.rows.length,
      errors: parsed.errors.slice(0, 50),
      errorCount: parsed.errors.length,
      skipped: parsed.skipped,
      periodStart: parsed.periodStart,
      periodEnd: parsed.periodEnd,
      duplicate: dup ? { id: dup.id, createdAt: dup.createdAt } : null,
      warning,
    });
  }
  if (warning) return NextResponse.json({ error: warning }, { status: 400 });
  if (dup) return NextResponse.json({ error: "이미 올린 파일과 똑같은 파일이에요. 다시 올리려면 이전 업로드를 먼저 취소해 주세요." }, { status: 409 });
  if (!parsed.rows.length) return NextResponse.json({ error: "저장할 수 있는 행이 없어요. 칸 연결과 오류를 확인해 주세요." }, { status: 400 });
  const imp = await commitImport({ brandId: f.brandId, def, fileName: file.name, hash, encoding: t.encoding, mapping, ...parsed, userId: session.uid });
  await prisma.auditLog.create({ data: { userId: session.uid, action: "DATA_IMPORT", target: imp.id, detail: { reportType: def.key, rows: parsed.rows.length } } });
  return NextResponse.json({ ok: true, id: imp.id, rowCount: parsed.rows.length, errorCount: parsed.errors.length });
});
