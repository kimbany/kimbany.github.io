import { acknowledgeAlert, snoozeAlert, toggleRule } from "@/app/actions/alerts";
import { RefreshAlerts } from "@/components/alerts/refresh-button";
import { Badge, Button, Card, CardHeader, EasyNote, Empty, PageHeader } from "@/components/ui/primitives";
import { evaluateAlerts } from "@/lib/alerts/evaluate";
import { DEFAULT_ALERT_RULES } from "@/lib/alerts/defaults";
import { hasRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { getScope } from "@/lib/scope";

const SEV = {
  URGENT: { label: "긴급", tone: "bad" },
  WARNING: { label: "주의", tone: "warn" },
  INFO: { label: "참고", tone: "info" },
  OPPORTUNITY: { label: "기회", tone: "good" },
} as const;

export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const { session, brandIds, brands } = await getScope();
  const { show } = await searchParams;
  const now = new Date();
  const alerts = await prisma.alert.findMany({
    where: {
      brandId: { in: brandIds },
      ...(show === "all" ? {} : { acknowledgedAt: null, OR: [{ snoozeUntil: null }, { snoozeUntil: { lt: now } }] }),
    },
    orderBy: [{ occurredAt: "desc" }],
    take: 100,
  });
  const rules = await prisma.alertRule.findMany({ where: { brandId: { in: brandIds } }, orderBy: { kind: "asc" } });
  const isAdmin = hasRole(session, "ADMIN");
  // 데이터가 없어 판단할 수 없는 규칙 (빈 입력으로 확인)
  const needs = evaluateAlerts(
    { brandName: "", rangeKey: "", grossSales: null, netSales: null, adSpend: null, adRevenueSimpleSum: null, dailySales: [], dailyAdSpend: [], campaigns: [], marginRate: null, failedSyncJobs: 0, hasInventory: false, hasHourlyBudget: false, hasRefundData: false, hasDiscountSchedule: false },
    [],
  ).needsData.filter((n) => !["SALES_DROP", "SPEND_SPIKE"].includes(n.kind));
  const bname = (id: string) => brands.find((b) => b.id === id)?.name ?? id;

  return (
    <div className="space-y-4">
      <PageHeader title="알림 센터" desc="문제가 될 만한 것을 자동으로 찾아 알려 드려요. 사이트 안에서만 보여 주고, 문자 · 메신저로 자동 발송하지 않아요." right={<RefreshAlerts />} />
      <div className="flex gap-3 text-[13px]">
        <a href="/alerts" className={show === "all" ? "text-muted" : "font-medium text-primary"}>확인 안 한 알림</a>
        <a href="/alerts?show=all" className={show === "all" ? "font-medium text-primary" : "text-muted"}>전체 기록</a>
      </div>
      {alerts.length === 0 ? (
        <Empty title="지금 볼 알림이 없어요" desc="'지금 점검하기'를 누르면 선택한 기간 데이터로 다시 점검해요." />
      ) : (
        <div className="space-y-3" data-testid="alert-list">
          {alerts.map((a) => {
            const ev = (a.evidence ?? {}) as Record<string, string>;
            return (
              <Card key={a.id} className={a.acknowledgedAt ? "opacity-60" : ""}>
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={SEV[a.severity].tone}>{SEV[a.severity].label}</Badge>
                      <Badge>{bname(a.brandId)}</Badge>
                      <span className="text-[11px] text-muted">{a.occurredAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</span>
                    </div>
                    <div className="font-medium">{a.title}</div>
                    <dl className="grid gap-1 pt-1 text-[12px] sm:grid-cols-[88px_minmax(0,1fr)]">
                      {a.checked ? (
                        <>
                          <dt className="font-semibold">확인한 것</dt>
                          <dd className="text-muted">{a.checked}</dd>
                        </>
                      ) : null}
                      {Object.keys(ev).length ? (
                        <>
                          <dt className="font-semibold">실제 숫자</dt>
                          <dd className="flex flex-wrap gap-x-4">
                            {Object.entries(ev).map(([k, v]) => (
                              <span key={k}>
                                {k}: <b className="num">{v}</b>
                              </span>
                            ))}
                          </dd>
                        </>
                      ) : null}
                      {a.criterion ? (
                        <>
                          <dt className="font-semibold">판정 기준</dt>
                          <dd className="text-muted">{a.criterion}</dd>
                        </>
                      ) : null}
                      <dt className="font-semibold">결론</dt>
                      <dd>{a.message}</dd>
                    </dl>
                    {a.expectedImpact ? <p className="text-[12px]">예상 영향: {a.expectedImpact}</p> : null}
                    {a.recommendation ? <p className="text-[12px]">할 일: {a.recommendation}</p> : null}
                  </div>
                  {!a.acknowledgedAt ? (
                    <div className="flex gap-2">
                      <form action={acknowledgeAlert}>
                        <input type="hidden" name="id" value={a.id} />
                        <Button size="sm">확인했어요</Button>
                      </form>
                      <form action={snoozeAlert}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="days" value="1" />
                        <Button size="sm">내일 다시</Button>
                      </form>
                    </div>
                  ) : (
                    <Badge>확인함</Badge>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      <Card>
        <CardHeader title="아직 판단할 수 없는 알림" desc="데이터가 없거나 규칙이 아직 준비 중인 알림이에요. 확인하지 않은 것을 '정상'이라고 하지 않아요." />
        <ul className="divide-y divide-line text-[13px]">
          {needs.map((n) => (
            <li key={n.kind} className="flex flex-wrap justify-between gap-2 px-4 py-2">
              <span>{n.label}</span>
              <span className="text-muted">{n.need}</span>
            </li>
          ))}
        </ul>
      </Card>
      <Card>
        <CardHeader title="알림 규칙" desc={isAdmin ? "관리자는 규칙을 켜고 끌 수 있어요" : "규칙 변경은 관리자만 할 수 있어요"} />
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead className="text-left text-[12px] text-muted">
              <tr>
                <th className="px-4 py-2">규칙</th>
                <th className="px-4 py-2">쉬운 설명</th>
                {brands.filter((b) => brandIds.includes(b.id)).map((b) => <th key={b.id} className="px-4 py-2 text-right">{b.name}</th>)}
              </tr>
            </thead>
            <tbody>
              {DEFAULT_ALERT_RULES.map((def) => (
                <tr key={def.kind} className="border-t border-line">
                  <td className="px-4 py-2 font-medium whitespace-nowrap">{def.label}</td>
                  <td className="px-4 py-2 text-muted">{def.easy}</td>
                  {brands.filter((b) => brandIds.includes(b.id)).map((b) => {
                    const r = rules.find((x) => x.brandId === b.id && x.kind === def.kind);
                    if (!r) return <td key={b.id} className="px-4 py-2 text-right text-muted">-</td>;
                    return (
                      <td key={b.id} className="px-4 py-2 text-right">
                        {isAdmin ? (
                          <form action={toggleRule}>
                            <input type="hidden" name="id" value={r.id} />
                            <Button size="sm">{r.enabled ? "켜짐" : "꺼짐"}</Button>
                          </form>
                        ) : (
                          <Badge>{r.enabled ? "켜짐" : "꺼짐"}</Badge>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <EasyNote>알림은 사이트 안에서만 보여요. 카카오톡 · 문자 · 메일 자동 발송은 사용자가 직접 켜기 전까지 하지 않아요 (현재 미구현).</EasyNote>
    </div>
  );
}
