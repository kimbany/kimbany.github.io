import { cancelImportAction } from "@/app/actions/imports";
import { UploadWizard } from "@/components/data/upload-wizard";
import { Badge, Button, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { hasRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { appMode } from "@/lib/data/mode";
import { reportType } from "@/lib/imports/report-types";
import { getScope } from "@/lib/scope";

const FRESH: Record<string, { label: string; tone: "good" | "warn" | "bad" | "neutral" | "info" }> = {
  FRESH: { label: "최신", tone: "good" },
  SYNCING: { label: "수집 중", tone: "info" },
  PROVISIONAL: { label: "잠정", tone: "warn" },
  DELAYED: { label: "지연", tone: "warn" },
  ERROR: { label: "오류", tone: "bad" },
  DISCONNECTED: { label: "미연결", tone: "neutral" },
};

const JOB_KIND: Record<string, string> = { SA_STATS: "검색광고 숫자", COMMERCE_ORDERS: "스마트스토어 주문 · 상품", META_STATS: "메타 광고 숫자", CAFE24_ORDERS: "카페24 매출 · 방문" };
const JOB_STATUS: Record<string, { label: string; tone: "good" | "bad" | "info" | "neutral" }> = {
  QUEUED: { label: "기다리는 중", tone: "info" },
  RUNNING: { label: "가져오는 중", tone: "info" },
  SUCCEEDED: { label: "완료", tone: "good" },
  FAILED: { label: "실패", tone: "bad" },
  CANCELLED: { label: "취소됨", tone: "neutral" },
};
const kst = (d: Date) => d.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });

export default async function DataPage({ searchParams }: { searchParams: Promise<{ sync?: string; ran?: string; left?: string }> }) {
  const { sync, ran, left } = await searchParams;
  const { session, brands, brandIds } = await getScope();
  const imports = await prisma.dataImport.findMany({ where: { brandId: { in: brandIds } }, orderBy: { createdAt: "desc" }, take: 50 });
  const accounts = await prisma.adAccount.findMany({ where: { brandId: { in: brandIds } } });
  const creds = await prisma.apiCredential.findMany({ where: { brandId: { in: brandIds } }, select: { brandId: true, kind: true, lastTestOk: true, lastTestedAt: true } });
  const jobs = await prisma.syncJob.findMany({ where: { brandId: { in: brandIds } }, orderBy: { createdAt: "desc" }, take: 20 });
  const canUpload = hasRole(session, "ANALYST");
  const bname = (id: string) => brands.find((b) => b.id === id)?.name ?? id;
  const kinds = [
    ["NAVER_SEARCHAD", "네이버 검색광고 API"],
    ["NAVER_COMMERCE", "스마트스토어 커머스 API"],
    ["NAVER_GFA", "GFA API (공식 대행사 승인 필요)"],
    ["META_ADS", "메타 광고 API"],
    ["CAFE24", "카페24 자사몰 API"],
  ] as const;

  return (
    <div className="space-y-4">
      <PageHeader title="데이터 관리" desc="어디서 데이터를 가져왔는지, 언제 가져왔는지, 무엇이 빠졌는지 보여 줘요" right={appMode() === "demo" ? <Badge tone="warn">데모 모드</Badge> : <Badge tone="good">실데이터 모드</Badge>} />
      <EasyNote>
        API 로 자동으로 가져오는 것이 가장 정확해요. API 를 아직 연결하지 않았거나 GFA 처럼 API 를 쓸 수 없는 경우, 네이버 화면에서 내려받은 엑셀 · CSV 를 여기 올리면 돼요. 같은 날짜 데이터가 여러 곳에 있으면 <b>API &gt; 업로드 &gt; 직접 입력 &gt; 데모</b> 순서로 하나만 써요 (두 번 더하지 않아요).
      </EasyNote>
      <Card>
        <CardHeader title="연결 상태" desc="API 연결은 설정 화면에서 해요" />
        <table className="w-full text-[13px]">
          <tbody>
            {brands.filter((b) => brandIds.includes(b.id)).flatMap((b) =>
              kinds.map(([k, label]) => {
                const c = creds.find((x) => x.brandId === b.id && x.kind === k);
                return (
                  <tr key={b.id + k} className="border-b border-line last:border-0">
                    <td className="px-4 py-2">{b.name}</td>
                    <td className="px-4 py-2">{label}</td>
                    <td className="px-4 py-2 text-right">
                      {!c ? <Badge>미연결</Badge> : c.lastTestOk ? <Badge tone="good">연결 확인됨</Badge> : c.lastTestedAt ? <Badge tone="bad">연결 실패</Badge> : <Badge tone="warn">저장됨 · 테스트 전</Badge>}
                    </td>
                  </tr>
                );
              }),
            )}
          </tbody>
        </table>
      </Card>
      {canUpload ? (
        <Card>
          <CardHeader title="보고서 올리기" desc="미리보기에서 칸 연결과 오류를 확인한 뒤 저장해요. 미리보기 단계에서는 아무것도 저장하지 않아요." />
          <UploadWizard brands={brands.filter((b) => brandIds.includes(b.id)).map((b) => ({ id: b.id, name: b.name }))} />
        </Card>
      ) : null}
      <Card>
        <CardHeader title="업로드 기록" desc="잘못 올렸으면 취소하세요. 그 파일로 들어간 숫자만 지워져요." />
        {imports.length === 0 ? (
          <p className="p-4 text-[13px] text-muted">아직 올린 파일이 없어요.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]" data-testid="import-history">
              <thead className="text-left text-[12px] text-muted">
                <tr>
                  <th className="px-4 py-2">올린 때</th><th className="px-4 py-2">브랜드</th><th className="px-4 py-2">종류</th><th className="px-4 py-2">파일</th><th className="px-4 py-2">기간</th><th className="px-4 py-2 text-right">줄 수</th><th className="px-4 py-2 text-right">오류</th><th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {imports.map((i) => (
                  <tr key={i.id} className={`border-t border-line ${i.status === "CANCELLED" ? "text-muted line-through" : ""}`}>
                    <td className="px-4 py-2 whitespace-nowrap">{i.createdAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" })}</td>
                    <td className="px-4 py-2">{bname(i.brandId)}</td>
                    <td className="px-4 py-2">{reportType(i.reportType)?.label ?? i.reportType}</td>
                    <td className="max-w-[200px] truncate px-4 py-2">{i.fileName}</td>
                    <td className="px-4 py-2 whitespace-nowrap">{i.periodStart?.toISOString().slice(0, 10)} ~ {i.periodEnd?.toISOString().slice(0, 10)}</td>
                    <td className="num px-4 py-2 text-right">{i.rowCount}</td>
                    <td className="num px-4 py-2 text-right">{(i.errorRows as unknown[]).length}</td>
                    <td className="px-4 py-2 text-right">
                      {i.status === "ACTIVE" && canUpload ? (
                        <form action={cancelImportAction}>
                          <input type="hidden" name="id" value={i.id} />
                          <Button size="sm">취소</Button>
                        </form>
                      ) : i.status === "CANCELLED" ? "취소됨" : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Card>
        <div id="jobs" />
        <CardHeader title="광고 계정 · 자동 수집 작업" desc="수집은 매시 7분에 자동으로 실행돼요. 설정의 '지금 수집'을 누르면 기다리지 않고 바로 가져와요." />
        {sync === "queued" ? (
          <p className="mx-4 rounded-md bg-primary/10 px-3 py-2 text-[13px]">
            수집을 예약했어요. <b>다음 매시 7분</b>에 가져오고, 끝나면 아래에 <b>완료</b>로 바뀌어요. 몇 분 뒤 새로고침해 보세요.
          </p>
        ) : sync === "done" ? (
          <p className="mx-4 rounded-md bg-primary/10 px-3 py-2 text-[13px]">
            바로 받아 왔어요 (작업 {Number(ran) || 0}개 완료). 이제 대시보드 · 대행사 검증에 반영돼요.
          </p>
        ) : sync === "partial" ? (
          <p className="mx-4 rounded-md bg-primary/10 px-3 py-2 text-[13px]">
            작업 {Number(ran) || 0}개를 바로 받아 왔어요. 지난 기간이 길어서 <b>{Number(left) || 0}개가 남았어요</b>. 설정에서 &lsquo;지금 수집&rsquo;을 한 번 더 누르거나, 매시 7분 자동 수집을 기다리면 이어서 받아요.
          </p>
        ) : null}
        <div className="grid gap-4 p-4 text-[13px] md:grid-cols-2">
          <ul className="space-y-1">
            {accounts.length === 0 ? <li className="text-muted">등록된 광고 계정이 없어요</li> : null}
            {accounts.map((a) => (
              <li key={a.id} className="flex justify-between gap-2">
                <span>{bname(a.brandId)} · {a.name}</span>
                <span className="flex items-center gap-2">
                  <Badge tone={FRESH[a.freshness].tone}>{FRESH[a.freshness].label}</Badge>
                  <span className="text-[11px] text-muted">{a.lastSyncedAt ? a.lastSyncedAt.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" }) : "수집 기록 없음"}</span>
                </span>
              </li>
            ))}
          </ul>
          <ul className="space-y-1">
            {jobs.length === 0 ? <li className="text-muted">자동 수집 기록이 아직 없어요 (API 를 연결하면 매시 7분에 생겨요)</li> : null}
            {jobs.map((j) => (
              <li key={j.id} className="flex justify-between gap-2">
                <span>{bname(j.brandId)} · {JOB_KIND[j.kind] ?? j.kind}{j.rangeStart && j.rangeEnd ? ` (지난 기간 ${j.rangeStart.toISOString().slice(5, 10)}~${j.rangeEnd.toISOString().slice(5, 10)})` : ""} <span className="text-[11px] text-muted">{kst(j.finishedAt ?? j.createdAt)}</span></span>
                <span className="flex items-center gap-2">
                  <Badge tone={JOB_STATUS[j.status]?.tone ?? "neutral"}>{JOB_STATUS[j.status]?.label ?? j.status}</Badge>
                  {j.lastError ? <span className="max-w-[200px] truncate text-[11px] text-bad">{j.lastError}</span> : null}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Card>
    </div>
  );
}
