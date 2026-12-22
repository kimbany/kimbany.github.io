import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { MetaAdsClient, isAllowedCall, mapInsightRow, normalizeAccountId, pickPurchase } from "@/lib/integrations/meta-ads/client";

const TOKEN = "EAAB-secret-token-value-1234567890";

function fakeFetch(pages: unknown[], status = 200) {
  const calls: string[] = [];
  const f = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push(url);
    expect(init?.method).toBe("GET");
    const body = pages[Math.min(calls.length - 1, pages.length - 1)];
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  });
  return { f: f as unknown as typeof fetch, calls };
}

describe("메타 광고 API (읽기 전용)", () => {
  it("성과 조회(GET insights)만 허용한다", () => {
    expect(isAllowedCall("GET", "/v27.0/act_123456/insights")).toBe(true);
    expect(isAllowedCall("POST", "/v27.0/act_123456/insights")).toBe(false);
    expect(isAllowedCall("POST", "/v27.0/act_123456/campaigns")).toBe(false);
    expect(isAllowedCall("GET", "/v27.0/act_123456/campaigns")).toBe(false);
    expect(isAllowedCall("POST", "/v27.0/120000000/")).toBe(false);
  });

  it("광고 계정 ID 정리", () => {
    expect(normalizeAccountId("123456789")).toBe("act_123456789");
    expect(normalizeAccountId(" act_123456789 ")).toBe("act_123456789");
    expect(() => normalizeAccountId("abc")).toThrow();
  });

  it("구매는 omni_purchase → 픽셀 구매 순으로 고른다", () => {
    expect(pickPurchase([{ action_type: "link_click", value: "9" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "3" }], [{ action_type: "offsite_conversion.fb_pixel_purchase", value: "75000" }])).toEqual({
      type: "offsite_conversion.fb_pixel_purchase",
      count: "3",
      value: "75000",
      click: null,
      view: null,
    });
    expect(pickPurchase([{ action_type: "omni_purchase", value: "4" }, { action_type: "offsite_conversion.fb_pixel_purchase", value: "3" }], []).type).toBe("omni_purchase");
    expect(pickPurchase(undefined, undefined)).toEqual({ type: null, count: "0", value: "0", click: { count: "0", value: "0" }, view: { count: "0", value: "0" } });
  });

  it("구매를 클릭 후 7일 · 조회 후 1일로 나눠 읽는다 (나눈 값이 없으면 null)", () => {
    const p = pickPurchase(
      [{ action_type: "omni_purchase", value: "10", "7d_click": "7", "1d_view": "3" }],
      [{ action_type: "omni_purchase", value: "300000", "7d_click": "220000", "1d_view": "80000" }],
    );
    expect(p.click).toEqual({ count: "7", value: "220000" });
    expect(p.view).toEqual({ count: "3", value: "80000" });
    // 조회 구매가 없으면 메타가 1d_view 칸을 뺀다 → 0
    expect(pickPurchase([{ action_type: "omni_purchase", value: "2", "7d_click": "2" }], [{ action_type: "omni_purchase", value: "1", "7d_click": "1" }]).view).toEqual({ count: "0", value: "0" });
    // 구매가 있는데 기간 칸이 하나도 없으면 모름
    expect(pickPurchase([{ action_type: "omni_purchase", value: "2" }], [{ action_type: "omni_purchase", value: "100" }]).click).toBeNull();
    const m = mapInsightRow({ actions: [{ action_type: "omni_purchase", value: "10", "7d_click": "7", "1d_view": "3" }], action_values: [{ action_type: "omni_purchase", value: "300000", "7d_click": "220000", "1d_view": "80000" }], date_start: "2026-12-20", date_stop: "2026-12-20" });
    expect(m).toMatchObject({ clickConversions: "7", clickRevenue: "220000", viewConversions: "3", viewRevenue: "80000" });
  });

  it("한 줄 변환: 클릭은 링크 클릭, 숫자가 아니면 0", () => {
    const m = mapInsightRow({ campaign_id: "1", campaign_name: "몽프루이 전환", spend: "12345.67", impressions: "1000", clicks: "80", inline_link_clicks: "50", account_currency: "KRW", date_start: "2026-12-20", date_stop: "2026-12-20" });
    expect(m).toMatchObject({ date: "2026-12-20", entityId: "1", spend: "12345.67", clicks: 50n, impressions: 1000n, conversions: "0", conversionRevenue: "0", currency: "KRW" });
    expect(mapInsightRow({ spend: "abc", date_start: "2026-12-20", date_stop: "2026-12-20" }).spend).toBe("0");
  });

  it("하루 단위 · 캠페인 단위로 요청하고, 다음 쪽이 있으면 after 로 이어 받는다", async () => {
    const { f, calls } = fakeFetch([
      { data: [{ campaign_id: "1", date_start: "2026-12-20", date_stop: "2026-12-20" }], paging: { cursors: { after: "CUR1" }, next: "https://graph.facebook.com/next" } },
      { data: [{ campaign_id: "2", date_start: "2026-12-21", date_stop: "2026-12-21" }], paging: { cursors: { after: "CUR2" } } },
    ]);
    const c = new MetaAdsClient({ adAccountId: "123456789", accessToken: TOKEN, appSecret: "app-secret-xyz" }, f);
    const rows = await c.dailyCampaignInsights("2026-12-20", "2026-12-21");
    expect(rows.map((r) => r.campaign_id)).toEqual(["1", "2"]);
    expect(calls).toHaveLength(2);
    const u = new URL(calls[0]);
    expect(u.origin + u.pathname).toBe("https://graph.facebook.com/v27.0/act_123456789/insights");
    expect(u.searchParams.get("level")).toBe("campaign");
    expect(u.searchParams.get("time_increment")).toBe("1");
    expect(JSON.parse(u.searchParams.get("time_range")!)).toEqual({ since: "2026-12-20", until: "2026-12-21" });
    expect(u.searchParams.get("fields")).toContain("inline_link_clicks");
    expect(JSON.parse(u.searchParams.get("action_attribution_windows")!)).toEqual(["7d_click", "1d_view"]);
    expect(u.searchParams.get("appsecret_proof")).toBe(createHmac("sha256", "app-secret-xyz").update(TOKEN).digest("hex"));
    expect(new URL(calls[1]).searchParams.get("after")).toBe("CUR1");
  });

  it("오류: 토큰 문제는 쉬운 말로, 토큰은 가리고, 다시 하지 않음", async () => {
    const { f } = fakeFetch([{ error: { code: 190, message: `Invalid OAuth access token ${TOKEN}` } }], 400);
    const c = new MetaAdsClient({ adAccountId: "123456789", accessToken: TOKEN }, f);
    const e = await c.dailyCampaignInsights("2026-12-20", "2026-12-20").catch((x) => x);
    expect(e.message).toContain("토큰이 만료됐거나");
    expect(e.message).not.toContain(TOKEN);
    expect(e.retryable).toBe(false);
  });

  it("오류: 호출 한도(17)는 나중에 다시", async () => {
    const { f } = fakeFetch([{ error: { code: 17, message: "User request limit reached" } }], 400);
    const e = await new MetaAdsClient({ adAccountId: "123456789", accessToken: TOKEN }, f).dailyCampaignInsights("2026-12-20", "2026-12-20").catch((x) => x);
    expect(e.retryable).toBe(true);
  });
});
