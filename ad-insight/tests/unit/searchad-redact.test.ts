import { describe, expect, it } from "vitest";
import { SearchAdClient } from "@/lib/integrations/naver-searchad/client";

describe("검색광고 오류 메시지", () => {
  it("응답에 들어온 액세스 라이선스를 가리고 쉬운 안내를 붙인다", async () => {
    const apiKey = "0100000000abcdef0123456789";
    const fetchImpl = async () =>
      new Response(JSON.stringify({ status: 403, detail: `Auth failed with api-key: ${apiKey}` }), { status: 403 });
    const c = new SearchAdClient({ customerId: "123", apiKey, secretKey: "AQAAAAsecretsecret" }, fetchImpl as typeof fetch);
    const err = await c.campaigns().catch((e: Error) => e);
    expect(String((err as Error).message)).not.toContain(apiKey);
    expect(String((err as Error).message)).toContain("인증 실패");
  });
});
