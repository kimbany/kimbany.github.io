import { beforeAll, describe, expect, it, vi } from "vitest";

vi.stubEnv("DB_BACKEND", "memory");

describe("실데이터 모드 전환 시 데모 데이터 정리", () => {
  let prisma: typeof import("@/lib/db/client").prisma;
  let purgeDemoOnce: typeof import("@/lib/db/purge-demo").purgeDemoOnce;
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/db/client"));
    ({ purgeDemoOnce } = await import("@/lib/db/purge-demo"));
    const { bootstrap } = await import("@/lib/db/bootstrap");
    await bootstrap(prisma, { demo: true, adminEmail: "a@example.com", adminPassword: "pw-123456789" });
    await prisma.storeDailyStat.create({ data: { brandId: "gyultamin", statDate: new Date("2026-12-13T00:00:00Z"), grossSales: "1000", source: "API" } });
  });

  it("demo 모드에서는 아무것도 지우지 않는다", async () => {
    vi.stubEnv("APP_MODE", "demo");
    expect(await purgeDemoOnce()).toBeNull();
    expect(await prisma.storeDailyStat.count({ where: { source: "DEMO" } })).toBeGreaterThan(0);
  });

  it("live 모드에서 DEMO · 샘플만 지우고 실제 데이터 · 계정은 남긴다. 두 번째는 실행하지 않는다", async () => {
    vi.stubEnv("APP_MODE", "live");
    const removed = await purgeDemoOnce();
    expect(removed).toBeGreaterThan(0);
    for (const m of ["storeDailyStat", "periodStat", "promotion", "campaignChange", "product"] as const) {
      expect(await (prisma[m] as unknown as { count(a: unknown): Promise<number> }).count({ where: { source: "DEMO" } })).toBe(0);
    }
    expect(await prisma.agencyReport.count({ where: { isSample: true } })).toBe(0);
    expect(await prisma.storeDailyStat.count({ where: { source: "API" } })).toBe(1);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.brand.count()).toBe(2);
    expect(await purgeDemoOnce()).toBeNull();
  });
});
