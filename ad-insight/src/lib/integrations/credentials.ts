import "server-only";
import { prisma } from "@/lib/db/client";
import { decryptSecret } from "@/lib/security/crypto";
import { addDays, seoulToday } from "@/lib/data/period";
import { encryptSecret } from "@/lib/security/crypto";
import { Cafe24Client, type Cafe24Tokens } from "./cafe24/client";
import { MetaAdsClient } from "./meta-ads/client";
import { CommerceClient } from "./naver-commerce/client";
import { SearchAdClient } from "./naver-searchad/client";

/** 저장된 인증정보를 서버에서만 복호화해 클라이언트를 만든다. 비밀값은 화면 · 로그로 나가지 않는다. */
export async function loadClient(credentialId: string) {
  const c = await prisma.apiCredential.findUnique({ where: { id: credentialId } });
  if (!c) throw new Error("인증정보를 찾을 수 없어요");
  const secret = JSON.parse(decryptSecret(c.encryptedSecret)) as Record<string, string>;
  if (c.kind === "NAVER_SEARCHAD") return { cred: c, kind: "SA" as const, client: new SearchAdClient({ apiKey: secret.apiKey, secretKey: secret.secretKey, customerId: c.publicId }) };
  if (c.kind === "NAVER_COMMERCE") return { cred: c, kind: "COMMERCE" as const, client: new CommerceClient({ clientId: c.publicId, clientSecret: secret.clientSecret, type: secret.accountId ? "SELLER" : "SELF", accountId: secret.accountId || undefined }) };
  if (c.kind === "META_ADS") return { cred: c, kind: "META" as const, client: new MetaAdsClient({ adAccountId: c.publicId, accessToken: secret.accessToken, appSecret: secret.appSecret || undefined }) };
  if (c.kind === "CAFE24") {
    const tokens = (secret.tokens ? JSON.parse(secret.tokens) : null) as Cafe24Tokens | null;
    // 카페24 refresh token 은 쓸 때마다 바뀌므로, 새 토큰을 받으면 바로 암호화해서 저장한다
    const save = async (t: Cafe24Tokens) => {
      await prisma.apiCredential.update({ where: { id: c.id }, data: { encryptedSecret: encryptSecret(JSON.stringify({ ...secret, tokens: JSON.stringify(t) })) } });
    };
    return { cred: c, kind: "CAFE24" as const, client: new Cafe24Client({ mallId: c.publicId, clientId: secret.clientId, clientSecret: secret.clientSecret, tokens }, save), hasTokens: !!tokens };
  }
  return { cred: c, kind: "GFA" as const, client: null };
}

/** 연결 테스트: 읽기 전용 호출 1번 (캠페인 목록 / 토큰 발급 + 상품 1개 조회) */
export async function testConnection(credentialId: string): Promise<{ ok: boolean; message: string }> {
  try {
    const l = await loadClient(credentialId);
    if (l.kind === "SA") {
      const list = await l.client.campaigns();
      return { ok: true, message: `캠페인 ${list.length}개 확인` };
    }
    if (l.kind === "COMMERCE") {
      await l.client.getToken(true);
      const r = await l.client.searchProducts(1, 1);
      return { ok: true, message: `토큰 발급 · 상품 조회 성공${r.totalElements !== undefined ? ` (상품 ${r.totalElements}개)` : ""}` };
    }
    if (l.kind === "META") {
      const today = seoulToday();
      const r = await l.client.accountCheck(addDays(today, -7), addDays(today, -1));
      if (r.currency && r.currency !== "KRW") return { ok: false, message: `이 광고 계정은 원화(KRW)가 아니라 ${r.currency} 예요. 원화 계정만 받아요.` };
      return { ok: true, message: `광고 계정 확인 · 최근 7일 광고비 ${Number(r.spend).toLocaleString("ko-KR")}원${r.currency ? "" : " (최근 7일 집행 없음)"}` };
    }
    if (l.kind === "CAFE24") {
      if (!l.hasTokens) return { ok: false, message: "아직 카페24 로그인 연결을 하지 않았어요. 오른쪽 '카페24 로그인으로 연결'을 눌러 주세요." };
      const y = addDays(seoulToday(), -1);
      const orders = await l.client.paidOrders(addDays(y, -6), y);
      let visits = "";
      try {
        const v = await l.client.dailyVisits(addDays(y, -6), y);
        visits = v.length ? ` · 방문 ${v.reduce((a, r) => a + r.visits, 0).toLocaleString("ko-KR")}` : " · 방문 숫자 없음";
      } catch (e) {
        visits = ` · 방문 통계는 못 받음 (${(e as Error).message.slice(0, 80)})`;
      }
      return { ok: true, message: `주문 조회 성공 · 최근 7일 결제 주문 ${orders.filter((o) => o.paid === "T" || o.paid === "M").length}건${visits}` };
    }
    return { ok: false, message: "GFA API 는 네이버 공식 대행사 승인 후에만 쓸 수 있어요. 지금은 보고서 업로드를 써 주세요." };
  } catch (e) {
    const m = (e as Error).message;
    return { ok: false, message: /fetch failed|ENOTFOUND|ECONN/.test(m) ? "API 서버에 연결하지 못했어요 (네트워크)" : m.slice(0, 300) };
  }
}
