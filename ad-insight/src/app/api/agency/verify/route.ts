import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { enhanceWithAi } from "@/lib/agency/ai";
import { loadMetaFacts } from "@/lib/agency/meta-facts";
import { parseMetaReport, verifyMetaReport } from "@/lib/agency/meta-report";
import { verifyAgencyReport } from "@/lib/agency/verify";
import { withErrors } from "@/lib/api/handler";
import { loadVerificationFacts } from "@/lib/data/event-facts";
import { extractReportText } from "@/lib/files/extract-text";

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().or(z.literal("").transform(() => undefined));
const schema = z.object({
  brandId: z.string().min(1).max(64),
  title: z.string().max(200).optional(),
  text: z.string().max(100_000).optional(),
  preStart: dateStr,
  preEnd: dateStr,
  postStart: dateStr,
  postEnd: dateStr,
});

export const POST = withErrors(async (req: Request) => {
  // 어느 단계에서 오래 걸리거나 멈추는지 서버 기록(Cloud Logging)에 남긴다 (내용 · 숫자는 남기지 않음)
  const t0 = Date.now();
  const step = (name: string) => console.info(`[agency-verify] ${name} ${Date.now() - t0}ms`);
  const session = await requireRole("ANALYST");
  const form = await req.formData();
  step("form");
  const f = schema.parse(Object.fromEntries([...form.entries()].filter(([, v]) => typeof v === "string")));
  await assertBrandAccess(session, f.brandId);

  let text = (f.text ?? "").trim();
  let inputType = "TEXT";
  let fileName: string | undefined;
  let metaReport: ReturnType<typeof parseMetaReport> = null;
  const file = form.get("file");
  if (file instanceof File && file.size > 0) {
    const buf = Buffer.from(await file.arrayBuffer());
    // 메타 광고관리자 원본 표가 들어 있는 엑셀이면 메타 숫자 · 자사몰 숫자로 검증한다
    if (/\.xlsx?$/i.test(file.name)) metaReport = parseMetaReport(buf);
    const ex = extractReportText(file.name, buf);
    if (!ex.ok) return NextResponse.json({ error: ex.error }, { status: 400 });
    step(`file ${metaReport ? "meta" : "general"}`);
    text = [text, ex.text].filter(Boolean).join("\n\n");
    inputType = ex.inputType;
    fileName = file.name;
  }
  if (!text) return NextResponse.json({ error: "대행사 보고서 내용을 붙여넣거나 파일을 올려 주세요." }, { status: 400 });

  if (metaReport) {
    const facts = await loadMetaFacts(f.brandId, metaReport);
    step("meta facts");
    const result = verifyMetaReport(metaReport, facts);
    let ai = null;
    let aiError: string | null = null;
    try {
      ai = await enhanceWithAi(f.brandId, text, result);
    } catch {
      aiError = "AI 보충 설명을 만들지 못했어요. 규칙 기반 결과만 보여 드려요.";
    }
    const w = metaReport.weeks;
    const report = await prisma.agencyReport.create({
      data: {
        brandId: f.brandId,
        title: f.title?.trim() || `메타 보고서 ${w[0].start}~${w[w.length - 1].end}`,
        inputType: "META_XLSX",
        fileName,
        extractedText: text.length > 200_000 ? `${text.slice(0, 200_000)}\n…(이하 생략: 보관용으로 앞부분만 저장)` : text,
        periodStart: new Date(w[0].start),
        periodEnd: new Date(w[w.length - 1].end),
        verifications: { create: { result: JSON.parse(JSON.stringify({ ...result, ai, aiError })), provider: ai ? "rules+openai" : "rules" } },
      },
    });
    step("saved");
    await prisma.auditLog.create({ data: { userId: session.uid, action: "AGENCY_VERIFY", target: report.id, detail: { kind: "meta" } } });
    return NextResponse.json({ id: report.id });
  }

  const window =
    f.preStart && f.preEnd && f.postStart && f.postEnd ? { preStart: f.preStart, preEnd: f.preEnd, postStart: f.postStart, postEnd: f.postEnd } : undefined;
  const facts = await loadVerificationFacts(f.brandId, window);
  step("facts");
  if (!facts) return NextResponse.json({ error: "비교할 기간 데이터가 없어요. 이벤트를 등록하거나 비교 기간을 입력해 주세요." }, { status: 400 });

  const result = verifyAgencyReport(text, facts);
  let ai = null;
  let aiError: string | null = null;
  try {
    ai = await enhanceWithAi(f.brandId, text, result);
  } catch {
    aiError = "AI 보충 설명을 만들지 못했어요. 규칙 기반 결과만 보여 드려요.";
  }

  const report = await prisma.agencyReport.create({
    data: {
      brandId: f.brandId,
      title: f.title?.trim() || `대행사 보고서 ${new Date().toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}`,
      inputType,
      fileName,
      // Firestore 문서 하나는 1MB 까지라 아주 긴 보고서는 앞부분만 보관 (판정은 전체로 했음)
      extractedText: text.length > 200_000 ? `${text.slice(0, 200_000)}\n…(이하 생략: 보관용으로 앞부분만 저장)` : text,
      periodStart: facts.comparison ? new Date(facts.comparison.post.start) : null,
      periodEnd: facts.comparison ? new Date(facts.comparison.post.end) : null,
      compareStart: facts.comparison ? new Date(facts.comparison.pre.start) : null,
      compareEnd: facts.comparison ? new Date(facts.comparison.pre.end) : null,
      verifications: {
        create: { result: JSON.parse(JSON.stringify({ ...result, ai, aiError })), provider: ai ? "rules+openai" : "rules" },
      },
    },
  });
  await prisma.auditLog.create({ data: { userId: session.uid, action: "AGENCY_VERIFY", target: report.id } });
  return NextResponse.json({ id: report.id });
});
