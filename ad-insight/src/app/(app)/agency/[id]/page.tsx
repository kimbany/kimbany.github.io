import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CheckCircle2, CircleAlert, Eye, HelpCircle, MessageSquare, XCircle } from "lucide-react";
import { Badge, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { MessageBuilder } from "@/components/agency/message-builder";
import { prisma } from "@/lib/db/client";
import { assertBrandAccess, requireSession } from "@/lib/auth/session";
import { VERDICT_INFO, type Verdict, type VerificationResult } from "@/lib/agency/verify";
import type { AgencyAi } from "@/lib/agency/ai";
import type { MetaAttribution } from "@/lib/agency/meta-report";
import { AttributionTable } from "@/components/agency/attribution-table";

const ICON = { good: CheckCircle2, bad: XCircle, warn: CircleAlert, neutral: HelpCircle } as const;

function VerdictBadge({ v }: { v: Verdict }) {
  const info = VERDICT_INFO[v];
  const I = ICON[info.tone];
  return (
    <Badge tone={info.tone} title={info.easy}>
      <I className="h-3 w-3" /> {info.label}
    </Badge>
  );
}

export default async function AgencyResultPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const report = await prisma.agencyReport.findUnique({
    where: { id },
    include: { brand: true, verifications: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  if (!report || !report.verifications[0]) notFound();
  try {
    await assertBrandAccess(session, report.brandId);
  } catch {
    notFound();
  }
  const r = report.verifications[0].result as unknown as VerificationResult & { ai?: AgencyAi | null; aiError?: string | null; attribution?: MetaAttribution | null };
  const aiByClaim = new Map((r.ai?.claimComments ?? []).map((c) => [c.claimId, c.comment]));
  const counts = r.claims.reduce<Record<string, number>>((a, c) => ({ ...a, [VERDICT_INFO[c.verdict].tone]: (a[VERDICT_INFO[c.verdict].tone] ?? 0) + 1 }), {});

  return (
    <div className="space-y-4">
      <Link href="/agency" className="inline-flex items-center gap-1 text-[12px] text-muted hover:text-fg">
        <ArrowLeft className="h-3 w-3" /> 검증 목록
      </Link>
      <PageHeader
        title={report.title}
        desc={`${report.brand.name} · ${report.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })} · ${report.verifications[0].provider === "rules" ? "내장 규칙으로 검사" : "내장 규칙 + AI 보충 설명"}`}
        right={report.isSample || report.title.startsWith("[샘플]") ? <Badge tone="warn">샘플 문구 · 실제 대행사 글 아님</Badge> : null}
      />

      {/* 1. 한 줄 결론 */}
      <Card className="p-5">
        <p className="text-[12px] font-semibold text-primary">한 줄 결론</p>
        <p className="mt-1 text-[18px] font-bold leading-snug" data-testid="headline">
          {r.headline}
        </p>
        <div className="mt-3 flex flex-wrap gap-2 text-[12px]">
          <Badge tone="good">맞음 {counts.good ?? 0}</Badge>
          <Badge tone="bad">과장 · 틀림 {counts.bad ?? 0}</Badge>
          <Badge tone="warn">확인 필요 {counts.warn ?? 0}</Badge>
          <Badge>검증 불가 {counts.neutral ?? 0}</Badge>
        </div>
        <ul className="mt-3 space-y-1 text-[13px] leading-relaxed">
          {(r.ai?.plainSummary?.length ? r.ai.plainSummary : r.summaryEasy).map((s) => (
            <li key={s}>· {s}</li>
          ))}
        </ul>
        {r.aiError ? <p className="mt-2 text-[12px] text-warn">{r.aiError}</p> : null}
      </Card>

      {r.attribution ? <AttributionTable a={r.attribution} /> : null}

      {/* 2. 진짜 살펴봐야 할 것 */}
      <Card>
        <CardHeader title="사장님이 진짜 살펴봐야 할 것" desc="돈이 크게 걸린 순서" right={<Eye className="h-4 w-4 text-primary" />} />
        <ol className="divide-y divide-line">
          {r.mustWatch.map((w, i) => (
            <li key={w.title} className="flex gap-3 px-4 py-3.5">
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-fg text-[11px] font-bold text-bg">{i + 1}</span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold">
                  {w.title} {w.impactLabel ? <Badge tone="bad" className="ml-1">{w.impactLabel}</Badge> : null}
                </p>
                <p className="mt-0.5 text-[13px] leading-relaxed">{w.easy}</p>
                <ul className="mt-1 text-[12px] text-muted">
                  {w.evidence.map((e) => (
                    <li key={e}>근거: {e}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
          {r.ai?.extraConcerns?.map((c) => (
            <li key={c} className="px-4 py-3 text-[13px]">
              <Badge tone="info">AI 추가 의견 · 가설</Badge> {c}
            </li>
          ))}
        </ol>
      </Card>

      {/* 3. 대행사 말 하나하나 */}
      <Card>
        <CardHeader title="대행사가 한 말, 하나씩 확인" desc="왼쪽은 대행사 말, 오른쪽은 무엇을 · 어떤 기준으로 확인했고 그래서 결론이 무엇인지" />
        <div className="divide-y divide-line">
          {r.claims.map((c) => (
            <div key={c.claimId} className="grid gap-3 px-4 py-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" data-testid="claim">
              <div>
                <VerdictBadge v={c.verdict} />
                <blockquote className="mt-2 border-l-2 border-line pl-3 text-[13px] text-muted">&ldquo;{c.sentence}&rdquo;</blockquote>
                <p className="mt-1.5 text-[12px] text-muted">→ {c.agencySays}</p>
              </div>
              <div className="space-y-2 text-[13px]">
                {c.checked ? (
                  <p>
                    <span className="mr-1 font-semibold">확인한 것</span>
                    <span className="text-muted">{c.checked}</span>
                  </p>
                ) : null}
                {c.criterion ? (
                  <p>
                    <span className="mr-1 font-semibold">판정 기준</span>
                    <span className="text-muted">{c.criterion}</span>
                  </p>
                ) : null}
                {c.actual.length ? (
                  <div>
                    <p className="font-semibold">실제 숫자</p>
                    <ul className="space-y-1">
                      {c.actual.map((a) => (
                        <li key={a} className="num">
                          · {a}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <EasyNote>
                  <b>결론: {VERDICT_INFO[c.verdict].label}</b> — {c.easy}
                </EasyNote>
                {aiByClaim.get(c.claimId) ? <p className="mt-1.5 text-[12px] text-muted">AI 보충: {aiByClaim.get(c.claimId)}</p> : null}
              </div>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 4. 보고서에 빠진 내용 */}
        <Card>
          <CardHeader title="보고서에 빠진 나쁜 소식" desc="실제 데이터에는 있는데 대행사가 말하지 않은 것" />
          <ul className="space-y-1.5 p-4 text-[13px]">
            {r.omittedNegatives.length === 0 ? <li className="text-muted">빠진 중요한 내용이 없어요.</li> : null}
            {r.omittedNegatives.map((o) => (
              <li key={o}>· {o}</li>
            ))}
          </ul>
        </Card>
        {/* 5. 점검표 */}
        <Card>
          <CardHeader title="대행사 보고서 점검표" />
          <ul className="divide-y divide-line">
            {r.checks.map((c) => (
              <li key={c.key} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[13px] font-semibold">{c.label}</p>
                  <VerdictBadge v={c.verdict} />
                </div>
                {c.evidence.length ? <p className="mt-1 text-[12px] font-semibold">확인한 숫자</p> : null}
                {c.evidence.map((e) => (
                  <p key={e} className="num text-[12px] text-muted">
                    · {e}
                  </p>
                ))}
                {c.criterion ? (
                  <p className="mt-1 text-[12px]">
                    <span className="font-semibold">판정 기준</span> <span className="text-muted">{c.criterion}</span>
                  </p>
                ) : null}
                <p className="mt-1 text-[12px] leading-relaxed">
                  <span className="font-semibold">결론</span> {c.easy}
                </p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* 6. 대행사에 확인 · 요청 */}
      <Card>
        <CardHeader title="대행사에 확인할 것 · 요청할 것" right={<MessageSquare className="h-4 w-4 text-primary" />} />
        <div className="grid gap-4 p-4 lg:grid-cols-2">
          {(["question", "request"] as const).map((k) => (
            <div key={k}>
              <p className="mb-2 text-[13px] font-semibold">{k === "question" ? "물어볼 것" : "요청할 것"}</p>
              <ol className="space-y-2 text-[13px]">
                {r.asks
                  .filter((a) => a.kind === k)
                  .map((a, i) => (
                    <li key={a.text}>
                      {i + 1}. {a.text}
                      <p className="text-[12px] text-muted">왜: {a.why}</p>
                    </li>
                  ))}
                {k === "question" && r.ai?.extraQuestions?.map((q) => <li key={q}>· {q} <Badge tone="info">AI</Badge></li>)}
              </ol>
            </div>
          ))}
        </div>
        <div className="border-t border-line p-4">
          <MessageBuilder result={r} />
        </div>
      </Card>

      <Card className="p-4 text-[12px] text-muted">
        <p className="font-semibold text-fg">분석 기준</p>
        {r.basis.map((b) => (
          <p key={b}>· {b}</p>
        ))}
        <p>· 대행사의 고의나 허위를 단정하지 않아요. 집계 기준 차이일 수 있으니 위 질문으로 확인해 보세요.</p>
        <details className="mt-2">
          <summary className="cursor-pointer">검증에 쓴 대행사 원문 보기</summary>
          <pre className="mt-2 whitespace-pre-wrap rounded bg-subtle p-3 text-[12px] text-fg">{report.extractedText}</pre>
        </details>
      </Card>
    </div>
  );
}
