import { z } from "zod";

export const ChatAnswerSchema = z.object({
  answer: z.string().describe("쉬운 말 답변 (3~8문장)"),
  checked: z.array(z.string()).describe("무엇을 확인했는지: 어떤 데이터 · 어떤 기간 · 어느 화면의 숫자인지 (facts 에 있는 것만)"),
  criteria: z.array(z.string()).describe("어떤 기준으로 판단했는지 (예: ROAS 100% 미만이면 광고비만큼도 못 판 것)"),
  conclusion: z.string().describe("그래서 결론 한두 문장. 확인된 사실만으로 말할 수 있는 만큼만"),
  facts: z.array(z.string()).describe("확인된 사실 (facts 의 숫자만)"),
  estimates: z.array(z.string()).describe("추정"),
  hypotheses: z.array(z.string()).describe("가설 — 확인이 필요한 것"),
  neededData: z.array(z.string()).describe("더 정확히 답하려면 필요한 데이터"),
  links: z.array(z.object({ label: z.string(), href: z.string() })).describe("근거 화면 링크 (/dashboard, /agency, /events, /sa, /profitability, /simulation, /costs, /ads 중)"),
});
export type ChatAnswer = z.infer<typeof ChatAnswerSchema>;
