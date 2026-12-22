import { describe, expect, it, vi } from "vitest";
import { Cafe24Client, aggregateCafe24Orders, authorizeUrl, cafe24Time, isAllowedCall, parseVisits, seoulDay } from "@/lib/integrations/cafe24/client";

const SECRET = "client-secret-xyz-123";
const NOW = Date.parse("2026-12-22T03:00:00Z"); // 한국 12:00

function fakeFetch(handler: (url: string, init: RequestInit) => { status?: number; body: unknown }) {
  const calls: { url: string; init: RequestInit }[] = [];
  const f = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const r = handler(url, init);
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 });
  });
  return { f: f as unknown as typeof fetch, calls };
}
const fresh = { accessToken: "AT1", refreshToken: "RT1", expiresAt: "2026-12-22T14:00:00.000", refreshExpiresAt: "2027-01-05T12:00:00.000" };

describe("카페24 (읽기 전용)", () => {
  it("허용된 호출만: 토큰, 주문 목록 조회, 방문자 조회", () => {
    expect(isAllowedCall("GET", "mall", "/api/v2/admin/orders")).toBe(true);
    expect(isAllowedCall("POST", "mall", "/api/v2/oauth/token")).toBe(true);
    expect(isAllowedCall("GET", "analytics", "/visitors/view")).toBe(true);
    expect(isAllowedCall("PUT", "mall", "/api/v2/admin/orders")).toBe(false);
    expect(isAllowedCall("POST", "mall", "/api/v2/admin/orders")).toBe(false);
    expect(isAllowedCall("GET", "mall", "/api/v2/admin/customers")).toBe(false);
  });

  it("로그인 주소에 읽기 권한만 담는다", () => {
    const u = new URL(authorizeUrl("monfruit", "CID", "https://app.example/api/oauth/cafe24/callback", "st"));
    expect(u.host).toBe("monfruit.cafe24api.com");
    expect(u.searchParams.get("scope")).toBe("mall.read_order mall.read_analytics");
    expect(u.searchParams.get("state")).toBe("st");
    expect(() => authorizeUrl("Bad Mall!", "CID", "x", "st")).toThrow();
  });

  it("시간대 없는 만료 시각은 한국 시간으로 본다", () => {
    expect(cafe24Time("2026-12-22T12:00:00.000")).toBe(Date.parse("2026-12-22T03:00:00Z"));
    expect(seoulDay("2026-12-01T23:30:00+09:00")).toBe("2026-12-01");
    expect(seoulDay("2026-12-01 23:30:00")).toBe("2026-12-01");
  });

  it("결제일 기준 하루 합계: 결제 안 된 주문은 빼고, 취소로 줄어든 만큼은 환불", () => {
    const days = aggregateCafe24Orders(
      [
        { order_id: "A", paid: "T", payment_date: "2026-12-01T10:00:00+09:00", initial_order_amount: { payment_amount: "30000.00" }, actual_order_amount: { payment_amount: "30000.00" } },
        { order_id: "B", paid: "T", payment_date: "2026-12-01T11:00:00+09:00", initial_order_amount: { payment_amount: "20000.00" }, actual_order_amount: { payment_amount: "0.00" }, canceled: "T" },
        { order_id: "B", paid: "T", payment_date: "2026-12-01T11:00:00+09:00", initial_order_amount: { payment_amount: "20000.00" } },
        { order_id: "C", paid: "F", payment_date: null, payment_amount: "9000.00" },
        { order_id: "D", paid: "M", payment_date: "2026-12-02T09:00:00+09:00", payment_amount: "5000.00" },
      ],
      ["2026-12-01", "2026-12-02", "2026-12-03"],
    );
    expect(days.map((d) => [d.date, d.gross.toString(), d.refund.toString(), d.net.toString(), d.orders])).toEqual([
      ["2026-12-01", "50000", "20000", "30000", 2],
      ["2026-12-02", "5000", "0", "5000", 1],
      ["2026-12-03", "0", "0", "0", 0],
    ]);
  });

  it("방문자 응답에서 날짜 · 방문수만 꺼낸다", () => {
    expect(parseVisits({ view: [{ date: "2026-12-01", visit_count: 120 }, { date: "2026-12-02", visit_count: "80" }] })).toEqual([
      { date: "2026-12-01", visits: 120 },
      { date: "2026-12-02", visits: 80 },
    ]);
    expect(parseVisits({ view: { date: "2026-12-01", visit_count: 5 } })).toEqual([{ date: "2026-12-01", visits: 5 }]);
    expect(parseVisits({ error: { code: 1 } })).toEqual([]);
  });

  it("토큰이 곧 만료되면 새로 받고, 바뀐 토큰을 바로 저장한다", async () => {
    const saved: string[] = [];
    const { f, calls } = fakeFetch((url) =>
      url.includes("/oauth/token")
        ? { body: { access_token: "AT2", refresh_token: "RT2", expires_at: "2026-12-22T14:00:00.000", refresh_token_expires_at: "2027-01-05T12:00:00.000" } }
        : { body: { orders: [] } },
    );
    const c = new Cafe24Client(
      { mallId: "monfruit", clientId: "CID", clientSecret: SECRET, tokens: { ...fresh, expiresAt: "2026-12-22T12:02:00.000" } },
      async (t) => void saved.push(t.refreshToken),
      f,
      () => NOW,
    );
    await c.paidOrders("2026-12-01", "2026-12-07");
    expect(saved).toEqual(["RT2"]);
    expect(calls[0].url).toBe("https://monfruit.cafe24api.com/api/v2/oauth/token");
    expect(String(calls[0].init.body)).toContain("grant_type=refresh_token");
    expect(String(calls[0].init.body)).toContain("refresh_token=RT1");
    const q = new URL(calls[1].url);
    expect(q.pathname).toBe("/api/v2/admin/orders");
    expect(q.searchParams.get("date_type")).toBe("pay_date");
    expect(q.searchParams.get("limit")).toBe("1000");
    expect((calls[1].init.headers as Record<string, string>).Authorization).toBe("Bearer AT2");
  });

  it("1000건이 차면 다음 쪽을 이어 받는다", async () => {
    let n = 0;
    const { f, calls } = fakeFetch(() => ({ body: { orders: Array.from({ length: n++ === 0 ? 1000 : 3 }, (_, i) => ({ order_id: `${n}-${i}` })) } }));
    const c = new Cafe24Client({ mallId: "monfruit", clientId: "CID", clientSecret: SECRET, tokens: fresh }, async () => {}, f, () => NOW);
    expect((await c.paidOrders("2026-12-01", "2026-12-07")).length).toBe(1003);
    expect(new URL(calls[1].url).searchParams.get("offset")).toBe("1000");
  });

  it("refresh token 이 만료되면 다시 로그인하라고 알려 주고 다시 하지 않는다", async () => {
    const { f } = fakeFetch(() => ({ body: {} }));
    const c = new Cafe24Client(
      { mallId: "monfruit", clientId: "CID", clientSecret: SECRET, tokens: { ...fresh, expiresAt: "2026-12-01T00:00:00.000", refreshExpiresAt: "2026-12-10T00:00:00.000" } },
      async () => {},
      f,
      () => NOW,
    );
    const e = await c.paidOrders("2026-12-01", "2026-12-07").catch((x) => x);
    expect(e.message).toContain("다시 눌러");
    expect(e.retryable).toBe(false);
  });

  it("오류 문구에서 비밀값을 가린다", async () => {
    const { f } = fakeFetch(() => ({ status: 401, body: { error: `invalid_client ${SECRET}` } }));
    const c = new Cafe24Client({ mallId: "monfruit", clientId: "CID", clientSecret: SECRET }, async () => {}, f, () => NOW);
    const e = await c.exchangeCode("code", "https://x/cb").catch((x) => x);
    expect(e.message).not.toContain(SECRET);
  });
});
