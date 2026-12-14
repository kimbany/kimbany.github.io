import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { CommerceClient } from "@/lib/integrations/naver-commerce/client";

describe("커머스 API 호출 제한", () => {
  it("429 를 받으면 잠깐 쉬고 다시 시도해 성공한다", async () => {
    let calls = 0;
    const fetchImpl = async (url: string | URL | Request) => {
      const u = String(url);
      if (u.includes("oauth2/token")) return new Response(JSON.stringify({ access_token: "t", expires_in: 10800 }), { status: 200 });
      calls++;
      if (calls === 1) return new Response(JSON.stringify({ code: "GW.RATE_LIMIT" }), { status: 429 });
      return new Response(JSON.stringify({ data: { lastChangeStatuses: [] } }), { status: 200 });
    };
    const c = new CommerceClient({ clientId: "cid", clientSecret: bcrypt.genSaltSync(4) }, fetchImpl as typeof fetch);
    const r = await c.lastChangedStatuses({ lastChangedFrom: "2026-12-13T00:00:00.000+09:00" });
    expect(r.data?.lastChangeStatuses).toEqual([]);
    expect(calls).toBe(2);
  });
});
