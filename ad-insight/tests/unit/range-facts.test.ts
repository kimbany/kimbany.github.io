import { beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");
vi.stubEnv("APP_MODE", "live");

describe("행사 등록이 없어도 고른 기간으로 분석한다", () => {
  beforeAll(async () => {
    const { prisma } = await import("@/lib/db/client");
    const { bootstrap } = await import("@/lib/db/bootstrap");
    await bootstrap(prisma, { demo: false, adminEmail: "a@example.com", adminPassword: "pw-123456789" });
    for (const [name, spend, rev] of [["감귤_파워링크", "50000", "0"], ["한라봉_쇼핑", "30000", "90000"]] as const) {
      await prisma.adDailyStat.create({
        data: { brandId: "gyultamin", adAccountId: "acc", platform: "NAVER_SA", statDate: new Date("2026-12-12T00:00:00Z"), level: "campaign", entityId: name, entityName: name, spend, conversionRevenue: rev, source: "API" },
      });
    }
  });

  it("캠페인 성과를 고른 기간에서 가져오고, 전 · 후 비교는 비운다", async () => {
    const { loadVerificationFacts } = await import("@/lib/data/event-facts");
    expect(await loadVerificationFacts("gyultamin")).toBeNull();
    const f = await loadVerificationFacts("gyultamin", undefined, { start: "2026-12-11", end: "2026-12-17" });
    expect(f?.comparison).toBeNull();
    expect(f?.campaignPeriod).toEqual({ start: "2026-12-11", end: "2026-12-17" });
    expect(f?.campaigns.map((c) => c.name).sort()).toEqual(["감귤_파워링크", "한라봉_쇼핑"]);
    const { verifyAgencyReport } = await import("@/lib/agency/verify");
    expect(verifyAgencyReport("", f!).mustWatch.some((w) => w.evidence.some((e) => e.includes("감귤_파워링크")))).toBe(true);
  });
});
