import { z } from "zod";

export const ChatAnswerSchema = z.object({
  answer: z.string().describe("쉬운 말 답변 (3~8문장)"),
  facts: z.array(z.string()).describe("확인된 사실 (facts 의 숫자만)"),
  estimates: z.array(z.string()).describe("추정"),
  hypotheses: z.array(z.string()).describe("가설 — 확인이 필요한 것"),
  neededData: z.array(z.string()).describe("더 정확히 답하려면 필요한 데이터"),
  links: z.array(z.object({ label: z.string(), href: z.string() })).describe("근거 화면 링크 (/dashboard, /agency, /events, /sa, /profitability, /simulation, /costs, /ads 중)"),
});
export type ChatAnswer = z.infer<typeof ChatAnswerSchema>;
