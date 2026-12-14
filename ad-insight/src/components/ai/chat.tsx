"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Card, Textarea } from "@/components/ui/primitives";
import type { ChatAnswer } from "@/lib/ai/chat-schema";

type Msg = { role: "user" | "assistant"; content: string; data?: ChatAnswer; provider?: string };

const EXAMPLES = [
  "어제 광고 왜 이렇게 안 좋았어?",
  "홀리데이 행사 전후를 쉽게 비교해 줘",
  "광고비가 가장 많이 낭비된 곳은?",
  "광고비를 늘리면 이익이 늘까?",
  "매출은 늘었는데 왜 이익은 줄었어?",
  "대행사 말이 맞는지 어떻게 확인해?",
];

function Section({ title, items, tone }: { title: string; items: string[]; tone: "good" | "warn" | "info" | "neutral" }) {
  if (!items.length) return null;
  return (
    <div className="mt-2">
      <Badge tone={tone}>{title}</Badge>
      <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[13px]">
        {items.map((x, i) => (
          <li key={i}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

export function AiChat({ initial, initialId }: { initial: Msg[]; initialId?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [cid, setCid] = useState<string | undefined>(initialId);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setBusy(true);
    setErr("");
    setMsgs((m) => [...m, { role: "user", content: question }]);
    setQ("");
    try {
      const r = await fetch("/api/ai/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ question, conversationId: cid }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "오류");
      setCid(j.conversationId);
      setMsgs((m) => [...m, { role: "assistant", content: j.answer.answer, data: j.answer, provider: j.provider }]);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="flex flex-col">
      <div className="max-h-[60vh] min-h-[280px] space-y-3 overflow-y-auto p-4" data-testid="chat-log">
        {msgs.length === 0 ? (
          <div className="text-[13px] text-muted">
            궁금한 걸 편하게 물어보세요. 아래 예시를 눌러도 돼요.
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((e) => (
                <button key={e} onClick={() => ask(e)} className="rounded-full border border-line px-3 py-1 text-[12px] hover:bg-subtle">
                  {e}
                </button>
              ))}
            </div>
          </div>
        ) : null}
        {msgs.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="ml-auto max-w-[80%] rounded-lg bg-primary/10 px-3 py-2 text-[13px]">
              {m.content}
            </div>
          ) : (
            <div key={i} className="max-w-[90%] rounded-lg border border-line px-3 py-2 text-[13px] leading-relaxed">
              <p>{m.content}</p>
              {m.data ? (
                <>
                  <Section title="확인한 것" items={m.data.checked ?? []} tone="neutral" />
                  <Section title="판단 기준" items={m.data.criteria ?? []} tone="neutral" />
                  <Section title="확인된 사실 (실제 숫자)" items={m.data.facts} tone="good" />
                  {m.data.conclusion ? <Section title="결론" items={[m.data.conclusion]} tone="info" /> : null}
                  <Section title="추정" items={m.data.estimates} tone="info" />
                  <Section title="가설 · 확인 필요" items={m.data.hypotheses} tone="warn" />
                  <Section title="더 필요한 데이터" items={m.data.neededData} tone="neutral" />
                  {m.data.links.length ? (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.data.links.map((l) => (
                        <Link key={l.href + l.label} href={l.href} className="text-[12px] text-primary underline">
                          {l.label} →
                        </Link>
                      ))}
                    </div>
                  ) : null}
                </>
              ) : null}
              {m.provider ? <div className="mt-1 text-[11px] text-muted">{m.provider === "rule" ? "규칙 기반 답변 (AI 키 없음)" : "AI 답변"}</div> : null}
            </div>
          ),
        )}
        {busy ? <div className="text-[13px] text-muted">생각하는 중…</div> : null}
      </div>
      <form
        className="flex gap-2 border-t border-line p-3"
        onSubmit={(e) => {
          e.preventDefault();
          ask(q);
        }}
      >
        <Textarea value={q} onChange={(e) => setQ(e.target.value)} rows={2} placeholder="예: 이번 주 광고 어땠어?" className="flex-1" maxLength={1000} name="question" />
        <Button type="submit" variant="primary" disabled={busy || !q.trim()}>
          물어보기
        </Button>
      </form>
      {err ? <div className="px-4 pb-3 text-[12px] text-bad">{err}</div> : null}
    </Card>
  );
}
