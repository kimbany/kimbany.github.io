import { createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { CommerceClient, commerceSecretSign } from "@/lib/integrations/naver-commerce/client";
import { toSafeOrder } from "@/lib/integrations/naver-commerce/safe-order";
import { SearchAdClient, isAllowedCall, mapStatRow } from "@/lib/integrations/naver-searchad/client";
import { searchAdHeaders, signSearchAd } from "@/lib/integrations/naver-searchad/sign";

describe("검색광고 API 서명", () => {
  it("timestamp.METHOD.uri 를 HMAC-SHA256 → base64 (쿼리 제외)", () => {
    const expected = createHmac("sha256", "secret").update("1700000000000.GET./ncc/campaigns").digest("base64");
    expect(signSearchAd("secret", "1700000000000", "get", "/ncc/campaigns?recordSize=10")).toBe(expected);
  });
  it("헤더 구성", () => {
    const h = searchAdHeaders({ apiKey: "k", secretKey: "s", customerId: "123" }, "GET", "/stats", 1);
    expect(h).toMatchObject({ "X-Timestamp": "1", "X-API-KEY": "k", "X-Customer": "123" });
  });
  it("광고를 바꾸는 호출은 막힘", () => {
    expect(isAllowedCall("GET", "/ncc/campaigns")).toBe(true);
    expect(isAllowedCall("POST", "/stat-reports")).toBe(true);
    expect(isAllowedCall("PUT", "/ncc/campaigns/cmp-1")).toBe(false);
    expect(isAllowedCall("PUT", "/ncc/keywords/k-1")).toBe(false);
    expect(isAllowedCall("DELETE", "/ncc/ads/a-1")).toBe(false);
    expect(isAllowedCall("POST", "/ncc/campaigns")).toBe(false);
  });
  it("stats 요청 형식 (가짜 fetch)", async () => {
    let url = "";
    const f = (async (u: string) => {
      url = u;
      return new Response(JSON.stringify({ data: [{ id: "c1", impCnt: 10, clkCnt: 2, salesAmt: 1100, ccnt: 1, convAmt: 30000 }] }), { headers: { "content-type": "application/json" } });
    }) as unknown as typeof fetch;
    const c = new SearchAdClient({ apiKey: "k", secretKey: "s", customerId: "1" }, f);
    const r = await c.stats({ ids: ["c1"], fields: ["impCnt"], since: "2026-12-07", until: "2026-12-13", timeIncrement: "1" });
    const q = new URL(url).searchParams;
    expect(q.get("id")).toBe("c1");
    expect(JSON.parse(q.get("timeRange")!)).toEqual({ since: "2026-12-07", until: "2026-12-13" });
    expect(mapStatRow(r.data[0])).toMatchObject({ spend: "1100", conversionRevenue: "30000", clicks: 2n });
  });
  it("여러 id + 일별은 거부", async () => {
    const c = new SearchAdClient({ apiKey: "k", secretKey: "s", customerId: "1" }, (async () => new Response("{}")) as unknown as typeof fetch);
    expect(() => c.stats({ ids: ["a", "b"], fields: [], since: "x", until: "y", timeIncrement: "1" })).toThrow();
  });
});

describe("커머스 API", () => {
  it("client_secret_sign = base64(bcrypt(clientId_timestamp, secret))", () => {
    const salt = bcrypt.genSaltSync(4);
    const sign = commerceSecretSign("cid", salt, 1700000000000);
    const decoded = Buffer.from(sign, "base64").toString("utf-8");
    expect(bcrypt.compareSync("cid_1700000000000", decoded)).toBe(true);
  });
  it("401 이면 토큰 다시 받고 재시도", async () => {
    const salt = bcrypt.genSaltSync(4);
    let tokenCalls = 0;
    let apiCalls = 0;
    const f = (async (u: string) => {
      if (u.endsWith("/oauth2/token")) {
        tokenCalls++;
        return new Response(JSON.stringify({ access_token: `t${tokenCalls}`, expires_in: 10800 }));
      }
      apiCalls++;
      return apiCalls === 1 ? new Response("{}", { status: 401 }) : new Response(JSON.stringify({ contents: [] }));
    }) as unknown as typeof fetch;
    const c = new CommerceClient({ clientId: "cid", clientSecret: salt }, f);
    await c.searchProducts();
    expect(tokenCalls).toBe(2);
    expect(apiCalls).toBe(2);
  });
  it("주문에서 개인정보 제거 · 구매자 가명", () => {
    const o = toSafeOrder(
      {
        order: { orderDate: "2026-12-10T10:00:00", ordererName: "홍길동", ordererTel: "010-1234-5678", ordererNo: "buyer-1" },
        productOrder: { productOrderId: "po1", productName: "샤인머스켓", quantity: 2, totalPaymentAmount: 39000, shippingAddress: { name: "홍길동", baseAddress: "서울" } },
      },
      (id) => `p_${id.length}`,
    );
    const s = JSON.stringify(o);
    expect(s).not.toContain("홍길동");
    expect(s).not.toContain("010");
    expect(s).not.toContain("서울");
    expect(o.customerKey).toBe("p_7");
    expect(o.totalPaymentAmount).toBe("39000");
  });
});
