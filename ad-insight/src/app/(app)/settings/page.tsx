import { deleteCredential, requestSync, testCredential } from "@/app/actions/settings";
import { SyncButton } from "@/components/settings/sync-button";
import { AiModelForm, BrandTargetsForm, CredentialForm } from "@/components/settings/forms";
import { Badge, Button, Card, CardHeader, EasyNote, PageHeader } from "@/components/ui/primitives";
import { aiConfigured } from "@/lib/ai/client";
import { hasRole } from "@/lib/auth/session";
import { prisma } from "@/lib/db/client";
import { appMode } from "@/lib/data/mode";
import { getScope } from "@/lib/scope";
import { mask } from "@/lib/security/crypto";
import { headers } from "next/headers";

const KIND = { NAVER_SEARCHAD: "검색광고 API", NAVER_COMMERCE: "커머스 API", NAVER_GFA: "GFA API", META_ADS: "메타 광고 API", CAFE24: "카페24 자사몰 API" } as const;
const pct = (v: { toString(): string } | null, x100 = false) => (v === null ? "" : String(Number(v.toString()) * (x100 ? 100 : 1)));

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { session, brands, brandIds } = await getScope();
  const sp = await searchParams;
  const cafe24Msg = typeof sp.cafe24 === "string" ? sp.cafe24.slice(0, 300) : null;
  const h = await headers();
  const origin = process.env.APP_URL?.replace(/\/$/, "") || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const cafe24Redirect = `${origin}/api/oauth/cafe24/callback`;
  const isAdmin = hasRole(session, "ADMIN");
  const isSuper = hasRole(session, "SUPER_ADMIN");
  const mine = brands.filter((b) => brandIds.includes(b.id));
  const creds = await prisma.apiCredential.findMany({ where: { brandId: { in: brandIds } }, orderBy: { createdAt: "asc" } });
  const org = await prisma.organization.findUnique({ where: { id: session.oid } });
  const aiModelSetting = ((org?.settings ?? {}) as { aiModel?: string }).aiModel ?? "";
  const bname = (id: string) => brands.find((b) => b.id === id)?.name ?? id;

  return (
    <div className="space-y-4">
      <PageHeader title="설정 · API 연결" desc="브랜드 목표, 광고 · 스토어 API 연결, AI 설정" />
      {cafe24Msg ? <EasyNote title="카페24 연결">{cafe24Msg}</EasyNote> : null}
      {!isAdmin ? <EasyNote>설정 변경은 관리자만 할 수 있어요. 지금은 보기만 가능해요.</EasyNote> : null}
      <Card>
        <CardHeader title="API 연결 (네이버 · 메타 · 카페24)" desc="저장된 연결 (비밀키는 보여 주지 않아요)" />
        <table className="w-full text-[13px]">
          <tbody>
            {creds.length === 0 ? <tr><td className="px-4 py-3 text-muted">아직 연결한 API 가 없어요. 아래에서 추가해 주세요.</td></tr> : null}
            {creds.map((c) => (
              <tr key={c.id} className="border-t border-line">
                <td className="px-4 py-2">{bname(c.brandId)}</td>
                <td className="px-4 py-2">{KIND[c.kind]} · {c.label}</td>
                <td className="num px-4 py-2 text-muted">{mask(c.publicId)}</td>
                <td className="px-4 py-2">
                  {c.lastTestedAt ? <Badge tone={c.lastTestOk ? "good" : "bad"}>{c.lastTestOk ? "연결됨" : "실패"}</Badge> : <Badge tone="warn">테스트 전</Badge>}
                  {c.lastTestMessage ? <span className="ml-2 text-[12px] text-muted">{c.lastTestMessage}</span> : null}
                </td>
                <td className="px-4 py-2 text-right">
                  {isAdmin ? (
                    <div className="flex justify-end gap-1">
                      {c.kind === "CAFE24" ? (
                        <a
                          href={`/api/oauth/cafe24/start?id=${encodeURIComponent(c.id)}`}
                          className={c.lastTestOk ? "inline-flex h-8 items-center rounded-md border border-line px-3 text-[12px]" : "inline-flex h-8 items-center rounded-md bg-primary px-3 text-[12px] font-medium text-white"}
                        >
                          {c.lastTestOk ? "카페24 다시 연결" : "카페24 로그인으로 연결"}
                        </a>
                      ) : null}
                      <form action={testCredential}><input type="hidden" name="id" value={c.id} /><Button size="sm">연결 테스트</Button></form>
                      <form action={requestSync}><input type="hidden" name="id" value={c.id} /><SyncButton disabled={!c.lastTestOk} /></form>
                      <form action={deleteCredential}><input type="hidden" name="id" value={c.id} /><Button size="sm">삭제</Button></form>
                    </div>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {isAdmin ? <CredentialForm brands={mine.map((b) => ({ id: b.id, name: b.name }))} cafe24Redirect={cafe24Redirect} /> : null}
        <div className="border-t border-line p-4 text-[12px] text-muted">
          <b>GFA(디스플레이 광고) API</b>는 네이버 공식 대행사만 승인받아 쓸 수 있는 베타 기능이에요. 그래서 여기서 연결하지 않고, GFA 화면에서 받은 보고서를 <a className="text-primary underline" href="/data">데이터 관리</a>에서 올려 주세요.
        </div>
      </Card>
      <Card>
        <CardHeader title="브랜드 목표" desc="ROAS · 이익률 목표는 진단 · 알림 기준으로 써요" />
        {mine.map((b) =>
          isAdmin ? (
            <BrandTargetsForm key={b.id} brand={{ id: b.id, name: b.name, targetRoas: pct(b.targetRoas), targetMarginRate: pct(b.targetMarginRate, true), targetDailySales: pct(b.targetDailySales), agencyFeeRate: pct(b.agencyFeeRate, true), externalAds: b.externalAds ?? null, naverAds: b.naverAds ?? null }} />
          ) : (
            <div key={b.id} className="p-4 text-[13px]">{b.name}: 목표 ROAS {pct(b.targetRoas) || "-"}%</div>
          ),
        )}
      </Card>
      <Card>
        <CardHeader title="AI 설정" right={aiConfigured() ? <Badge tone="good">OPENAI_API_KEY 설정됨</Badge> : <Badge tone="warn">키 없음 · 규칙 기반으로 동작</Badge>} />
        {isSuper ? <AiModelForm current={aiModelSetting} /> : <p className="p-4 text-[13px] text-muted">모델 변경은 최고 관리자만 할 수 있어요.</p>}
        <p className="px-4 pb-4 text-[12px] text-muted">API 키는 화면에서 넣지 않고 서버 환경변수(OPENAI_API_KEY)로만 설정해요. AI 에는 계산된 숫자만 보내고, 고객 개인정보 · API 비밀키는 보내지 않아요.</p>
      </Card>
      <Card>
        <CardHeader title="운영 모드" />
        <p className="p-4 text-[13px]">
          현재 <b>{appMode() === "demo" ? "데모 모드" : "실데이터 모드"}</b>예요. {appMode() === "demo" ? "데모 숫자가 함께 보여요. 실제 연결 후에는 서버 환경변수 APP_MODE=live 로 바꾸면 데모 숫자가 빠져요." : "데모 숫자는 쓰지 않아요."}
        </p>
      </Card>
    </div>
  );
}
