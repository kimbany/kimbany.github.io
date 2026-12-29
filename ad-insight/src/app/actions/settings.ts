"use server";
import { jobKindOf } from "@/lib/sync/kinds";
import { runNowFor } from "@/lib/sync/runner";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireRole } from "@/lib/auth/session";
import { testConnection } from "@/lib/integrations/credentials";
import { encryptSecret } from "@/lib/security/crypto";
import { AD_NETWORK_KEYS } from "@/lib/analysis/channels";

type R = { ok?: boolean; error?: string; message?: string };
const pct = z.coerce.number().min(0).max(1000).optional().or(z.literal("").transform(() => undefined));

export async function saveBrandTargets(_: unknown, form: FormData): Promise<R> {
  const s = await requireRole("ADMIN");
  const p = z
    .object({ brandId: z.string().min(1).max(64), targetRoas: pct, targetMarginRate: pct, targetDailySales: z.coerce.number().min(0).optional().or(z.literal("").transform(() => undefined)), agencyFeeRate: pct })
    .safeParse(Object.fromEntries(form));
  if (!p.success) return { error: "숫자를 확인해 주세요." };
  await assertBrandAccess(s, p.data.brandId);
  // 네이버 밖 외부 광고 (체크한 것만). 목록에 없는 값은 버린다
  const externalAds = form.getAll("externalAds").map(String).filter((k) => AD_NETWORK_KEYS.includes(k));
  const naverAds = form.getAll("naverAds").map(String).filter((k) => k === "sa" || k === "gfa");
  await prisma.brand.update({
    where: { id: p.data.brandId },
    data: {
      externalAds: externalAds.join(","),
      naverAds: naverAds.join(","),
      targetRoas: p.data.targetRoas,
      targetMarginRate: p.data.targetMarginRate !== undefined ? p.data.targetMarginRate / 100 : undefined,
      targetDailySales: p.data.targetDailySales,
      agencyFeeRate: p.data.agencyFeeRate !== undefined ? p.data.agencyFeeRate / 100 : undefined,
    },
  });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "BRAND_TARGETS", target: p.data.brandId } });
  revalidatePath("/settings");
  return { ok: true, message: "저장했어요." };
}

export async function saveAiModel(_: unknown, form: FormData): Promise<R> {
  const s = await requireRole("SUPER_ADMIN");
  const model = z.string().trim().max(80).regex(/^[\w.\-:]*$/).safeParse(form.get("aiModel"));
  if (!model.success) return { error: "모델 이름을 확인해 주세요." };
  const org = await prisma.organization.findUnique({ where: { id: s.oid } });
  if (!org) return { error: "조직을 찾을 수 없어요." };
  await prisma.organization.update({ where: { id: org.id }, data: { settings: { ...((org.settings ?? {}) as object), aiModel: model.data || undefined } } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "AI_MODEL", detail: { model: model.data } } });
  revalidatePath("/settings");
  return { ok: true, message: "저장했어요." };
}

const credSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("NAVER_SEARCHAD"), brandId: z.string().min(1), label: z.string().max(100).optional(), customerId: z.string().trim().regex(/^\d{1,20}$/, "고객 ID 는 숫자예요"), apiKey: z.string().trim().min(10).max(500), secretKey: z.string().trim().min(10).max(500) }),
  z.object({ kind: z.literal("NAVER_COMMERCE"), brandId: z.string().min(1), label: z.string().max(100).optional(), clientId: z.string().trim().min(5).max(200), clientSecret: z.string().trim().min(10).max(500), accountId: z.string().trim().max(100).optional() }),
  z.object({
    kind: z.literal("CAFE24"),
    brandId: z.string().min(1),
    label: z.string().max(100).optional(),
    mallId: z.string().trim().toLowerCase().regex(/^[a-z0-9][a-z0-9-]{1,49}$/, "쇼핑몰 ID 는 영문 소문자 · 숫자예요 (예: monfruit)"),
    clientId: z.string().trim().min(5).max(200),
    clientSecret: z.string().trim().min(5).max(500),
  }),
  z.object({
    kind: z.literal("META_ADS"),
    brandId: z.string().min(1),
    label: z.string().max(100).optional(),
    adAccountId: z.string().trim().regex(/^(act_)?\d{5,25}$/i, "광고 계정 ID 는 숫자예요 (예: act_1234567890)"),
    accessToken: z.string().trim().min(20, "토큰이 너무 짧아요").max(2000),
    appSecret: z.string().trim().max(200).optional(),
  }),
]);

export async function saveCredential(_: unknown, form: FormData): Promise<R> {
  const s = await requireRole("ADMIN");
  const p = credSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message ?? "입력값을 확인해 주세요." };
  const d = p.data;
  await assertBrandAccess(s, d.brandId);
  const publicId =
    d.kind === "NAVER_SEARCHAD" ? d.customerId : d.kind === "META_ADS" ? `act_${d.adAccountId.replace(/^act_/i, "")}` : d.kind === "CAFE24" ? d.mallId : d.clientId;
  const secret =
    d.kind === "NAVER_SEARCHAD"
      ? { apiKey: d.apiKey, secretKey: d.secretKey }
      : d.kind === "META_ADS"
        ? { accessToken: d.accessToken, appSecret: d.appSecret ?? "" }
        : d.kind === "CAFE24"
          ? { clientId: d.clientId, clientSecret: d.clientSecret }
          : { clientSecret: d.clientSecret, accountId: d.accountId ?? "" };
  const existing = await prisma.apiCredential.findFirst({ where: { brandId: d.brandId, kind: d.kind } });
  const data = { label: d.label || (d.kind === "NAVER_SEARCHAD" ? "검색광고" : d.kind === "META_ADS" ? "메타 광고" : d.kind === "CAFE24" ? "카페24 자사몰" : "스마트스토어"), publicId, encryptedSecret: encryptSecret(JSON.stringify(secret)), lastTestedAt: null, lastTestOk: null, lastTestMessage: null };
  const cred = existing ? await prisma.apiCredential.update({ where: { id: existing.id }, data }) : await prisma.apiCredential.create({ data: { brandId: d.brandId, kind: d.kind, ...data } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "CREDENTIAL_SAVE", target: cred.id, detail: { kind: d.kind, brandId: d.brandId } } });
  revalidatePath("/settings");
  return {
    ok: true,
    message: d.kind === "CAFE24" ? "암호화해서 저장했어요. 위 목록에서 '카페24 로그인으로 연결'을 눌러 주세요." : "암호화해서 저장했어요. '연결 테스트'를 눌러 확인해 주세요.",
  };
}

async function ownCred(form: FormData) {
  const s = await requireRole("ADMIN");
  const id = z.string().max(40).parse(form.get("id"));
  const c = await prisma.apiCredential.findUnique({ where: { id } });
  if (!c) throw new Error("인증정보를 찾을 수 없어요");
  await assertBrandAccess(s, c.brandId);
  return { s, c };
}

export async function testCredential(form: FormData) {
  const { s, c } = await ownCred(form);
  const r = await testConnection(c.id);
  await prisma.apiCredential.update({ where: { id: c.id }, data: { lastTestedAt: new Date(), lastTestOk: r.ok, lastTestMessage: r.message } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "CREDENTIAL_TEST", target: c.id, detail: { ok: r.ok } } });
  revalidatePath("/settings");
}

export async function deleteCredential(form: FormData) {
  const { s, c } = await ownCred(form);
  await prisma.apiCredential.delete({ where: { id: c.id } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "CREDENTIAL_DELETE", target: c.id } });
  revalidatePath("/settings");
}

/** 수동 동기화 요청: 작업 대기열에 넣기만 한다 (실제 수집은 worker) */
export async function requestSync(form: FormData) {
  const { s, c } = await ownCred(form);
  const kind = jobKindOf(c.kind);
  if (!kind) redirect("/settings");
  const dedupeKey = `${kind}:${c.id}:manual`;
  const running = await prisma.syncJob.findFirst({ where: { dedupeKey, status: { in: ["QUEUED", "RUNNING"] } } });
  if (!running) await prisma.syncJob.create({ data: { kind, brandId: c.brandId, targetId: c.id, dedupeKey } });
  await prisma.auditLog.create({ data: { userId: s.uid, action: "SYNC_REQUEST", target: c.id } });
  // 누르는 즉시 받아 온다 (최대 약 1분 40초). 못 끝낸 것은 다음 매시 7분에 이어서
  const { ran, left } = await runNowFor(c);
  revalidatePath("/data");
  redirect(`/data?sync=${left ? "partial" : "done"}&ran=${ran}&left=${left}#jobs`);
}
