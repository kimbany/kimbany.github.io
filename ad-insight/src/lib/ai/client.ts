import "server-only";
import { createHash } from "node:crypto";
import OpenAI from "openai";
import { zodTextFormat } from "openai/helpers/zod";
import type { z } from "zod";
import { prisma } from "@/lib/db/client";
import { redact } from "@/lib/security/sanitize";
import { BASE_SYSTEM } from "./prompts";

export function aiConfigured() {
  return !!process.env.OPENAI_API_KEY;
}

/** 모델: 관리자 설정(조직 settings.aiModel) > 환경변수 OPENAI_MODEL */
export async function aiModel(): Promise<string> {
  const org = await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } });
  const s = (org?.settings ?? {}) as { aiModel?: string };
  return s.aiModel || process.env.OPENAI_MODEL || "gpt-5-mini";
}

/** 1M 토큰당 단가(USD) — 관리자가 환경변수로 넣는다. 없으면 비용은 '단가 미설정' */
function price() {
  const i = Number(process.env.OPENAI_PRICE_INPUT_PER_1M);
  const o = Number(process.env.OPENAI_PRICE_OUTPUT_PER_1M);
  return Number.isFinite(i) && Number.isFinite(o) && i > 0 ? { i, o } : null;
}

export interface StructuredCall<T extends z.ZodType> {
  kind: string;
  brandId?: string | null;
  schema: T;
  /** facts 와 질문 — 인증정보 · 개인정보는 넣지 않는다 */
  input: unknown;
  instructions: string;
  /** 캐시 사용 여부 (채팅은 false) */
  cache?: boolean;
  /** 이 시간이 지나면 포기 (기본 120초) */
  timeoutMs?: number;
}

/** 구조화 출력 호출 + 캐시 + 사용량 기록 */
export async function callStructured<T extends z.ZodType>(c: StructuredCall<T>): Promise<{ data: z.infer<T>; cached: boolean; model: string }> {
  const model = await aiModel();
  const payload = JSON.stringify(redact(c.input));
  const salt = c.cache === false ? `|${Date.now()}|${Math.random()}` : "";
  const cacheKey = createHash("sha256").update(`${c.kind}|${model}|${c.instructions}|${payload}${salt}`).digest("hex");
  if (c.cache !== false) {
    const hit = await prisma.aiAnalysis.findUnique({ where: { cacheKey } });
    if (hit) return { data: hit.output as z.infer<T>, cached: true, model };
  }
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: c.timeoutMs ?? 120_000, maxRetries: 1 });
  const res = await client.responses.parse({
    model,
    instructions: `${BASE_SYSTEM}\n\n${c.instructions}`,
    input: payload,
    text: { format: zodTextFormat(c.schema, c.kind.replace(/[^a-z_]/gi, "_")) },
  });
  const data = res.output_parsed as z.infer<T>;
  if (data === null || data === undefined) throw new Error("AI 응답을 해석하지 못했어요.");
  const inTok = res.usage?.input_tokens ?? null;
  const outTok = res.usage?.output_tokens ?? null;
  const p = price();
  await prisma.aiAnalysis.upsert({
    where: { cacheKey },
    update: {},
    create: {
      cacheKey,
      kind: c.kind,
      brandId: c.brandId ?? null,
      input: JSON.parse(payload),
      output: data as object,
      provider: "openai",
      model,
      inputTokens: inTok,
      outputTokens: outTok,
      costUsd: p && inTok !== null && outTok !== null ? (inTok * p.i + outTok * p.o) / 1_000_000 : null,
    },
  });
  return { data, cached: false, model };
}

/** 최근 N일 AI 사용량 (호출 수 · 토큰 · 비용) */
export async function aiUsage(days = 30) {
  const since = new Date(Date.now() - days * 86400_000);
  return prisma.aiAnalysis.aggregate({ where: { createdAt: { gte: since } }, _sum: { inputTokens: true, outputTokens: true, costUsd: true }, _count: true });
}
