import Link from "next/link";
import { AiChat } from "@/components/ai/chat";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import type { ChatAnswer } from "@/lib/ai/chat-schema";
import { aiConfigured, aiModel, aiUsage } from "@/lib/ai/client";
import { requireSession } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { num } from "@/lib/format";

export default async function AiPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const session = await requireSession();
  const { c } = await searchParams;
  const convs = await prisma.aiConversation.findMany({ where: { userId: session.uid }, orderBy: { updatedAt: "desc" }, take: 15 });
  const current = c ? await prisma.aiConversation.findFirst({ where: { id: c, userId: session.uid }, include: { messages: { orderBy: { createdAt: "asc" } } } }) : null;
  const configured = aiConfigured();
  const model = await aiModel();
  const usage = await aiUsage(30);

  return (
    <div className="space-y-4">
      <PageHeader title="AI 분석 비서" desc="지금 화면에 선택된 브랜드 · 기간의 계산 결과만 보고 대답해요" right={configured ? <Badge tone="good">AI 연결됨</Badge> : <Badge tone="warn">AI 키 없음 · 규칙 기반 답변</Badge>} />
      <EasyNote>
        숫자는 모두 이 사이트가 직접 계산한 값만 써요. AI 가 숫자를 새로 지어내지 않도록 막아 두었고, 답은 <b>확인된 사실 · 추정 · 가설</b>로 나눠 보여 드려요. 고객 이름 · 연락처 · API 키는 AI 에 보내지 않아요.
      </EasyNote>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_260px]">
        <AiChat
          key={current?.id ?? "new"}
          initialId={current?.id}
          initial={(current?.messages ?? []).map((m) => ({ role: m.role as "user" | "assistant", content: m.content, data: (m.data ?? undefined) as ChatAnswer | undefined, provider: m.provider ?? undefined }))}
        />
        <div className="space-y-4">
          <Card>
            <CardHeader title="지난 대화" right={<Link href="/ai" className="text-[12px] text-primary">새 대화</Link>} />
            <ul className="p-2 text-[13px]">
              {convs.length === 0 ? <li className="px-2 py-1 text-muted">아직 없어요</li> : null}
              {convs.map((v) => (
                <li key={v.id}>
                  <Link href={`/ai?c=${v.id}`} className={`block truncate rounded px-2 py-1 hover:bg-subtle ${v.id === c ? "bg-subtle font-medium" : ""}`}>
                    {v.title}
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title="AI 사용량 (최근 30일)" />
            <dl className="space-y-1 p-4 text-[13px]">
              <div className="flex justify-between"><dt>모델</dt><dd>{configured ? model : "-"}</dd></div>
              <div className="flex justify-between"><dt>호출 수</dt><dd className="num">{num(usage._count)}</dd></div>
              <div className="flex justify-between"><dt>입력 토큰</dt><dd className="num">{num(usage._sum.inputTokens ?? 0)}</dd></div>
              <div className="flex justify-between"><dt>출력 토큰</dt><dd className="num">{num(usage._sum.outputTokens ?? 0)}</dd></div>
              <div className="flex justify-between"><dt>추정 비용</dt><dd className="num">{usage._sum.costUsd ? `$${Number(usage._sum.costUsd).toFixed(4)}` : "단가 미설정"}</dd></div>
            </dl>
          </Card>
        </div>
      </div>
    </div>
  );
}
